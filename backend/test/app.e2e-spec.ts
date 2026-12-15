import nodeHttp from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { CardsService } from './../src/cards/cards.service.js';

// Needs a running MongoDB. Uses a separate database that is dropped afterwards.
process.env.MONGODB_URI =
  process.env.MONGODB_TEST_URI ??
  'mongodb://localhost:27017/german-flashcards-test';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const SVG = '<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="50" fill="red"/></svg>';
/** Stands in for Gemini, OpenAI and Anthropic. */
const seen: { path: string; key?: string; model?: string }[] = [];
const fakeAi = nodeHttp.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = JSON.parse(body || '{}');
    const key = (req.headers['x-goog-api-key'] ?? req.headers['x-api-key'] ?? req.headers.authorization) as string;
    seen.push({ path: req.url ?? '', key, model: json.model });
    const prompt = JSON.stringify(json);
    const answer = prompt.includes('Reply with one JSON object')
      ? '```json\n{"example": "Der Hund schläft.", "exampleTranslation": "The dog is sleeping.", "article": "das", "wordType": "verbish", ' +
        '"examples": [{"text": "Der Hund bellt.", "translation": "The dog barks."}, "Ich habe einen Hund.", {"text": ""}, {"text": "A"}, {"text": "B"}]}\n```'
      : SVG;
    res.setHeader('content-type', 'application/json');
    if (req.url?.startsWith('/v1beta/')) {
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: answer }] } }] }));
    } else if (req.url === '/v1/responses') {
      res.end(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: answer }] }] }));
    } else {
      res.end(JSON.stringify({
        id: 'msg_1', type: 'message', role: 'assistant', model: json.model,
        content: [{ type: 'text', text: answer }], stop_reason: 'end_turn', stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }));
    }
  });
});

describe('Flash card API (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());

  async function signUp(username: string) {
    const res = await http()
      .post('/auth/register')
      .send({ username, password: 'secret123' })
      .expect(201);
    return `Bearer ${res.body.token}`;
  }

  beforeAll(async () => {
    await new Promise<void>((r) => fakeAi.listen(0, r));
    const port = (fakeAi.address() as AddressInfo).port;
    process.env.GEMINI_BASE_URL = `http://localhost:${port}/v1beta/models`;
    process.env.OPENAI_BASE_URL = `http://localhost:${port}/v1`;
    process.env.ANTHROPIC_BASE_URL = `http://localhost:${port}`;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.get<Connection>(getConnectionToken()).dropDatabase();
    await app.init();
  });

  afterAll(async () => {
    await app.get<Connection>(getConnectionToken()).dropDatabase();
    await app.close();
    fakeAi.close();
  });

  it('requires login', async () => {
    await http().get('/decks').expect(401);
  });

  it('signs up, rejects duplicates, logs in', async () => {
    await signUp('Anna');
    await http()
      .post('/auth/register')
      .send({ username: 'anna', password: 'secret123' })
      .expect(409);
    await http()
      .post('/auth/login')
      .send({ username: 'ANNA', password: 'wrong-pw' })
      .expect(401);
    const res = await http()
      .post('/auth/login')
      .send({ username: 'anna', password: 'secret123' })
      .expect(200);
    expect(res.body.user.username).toBe('anna');
  });

  it('gives each new user a starter deck, studies and reviews a card', async () => {
    const auth = await signUp('ben');
    const decks = await http()
      .get('/decks')
      .set('Authorization', auth)
      .expect(200);
    expect(decks.body).toHaveLength(1);
    const deck = decks.body[0];
    expect(deck.dueCards).toBe(deck.totalCards);

    const queue = await http()
      .get(`/decks/${deck._id}/study?limit=5`)
      .set('Authorization', auth)
      .expect(200);
    expect(queue.body).toHaveLength(5);
    expect(queue.body[0].image).toMatch(/^data:image\/svg\+xml;base64,/);

    const reviewed = await http()
      .post(`/cards/${queue.body[0]._id}/review`)
      .set('Authorization', auth)
      .send({ known: true })
      .expect(201);
    expect(reviewed.body.box).toBe(1);
  });

  it("keeps users' decks apart", async () => {
    const a = await signUp('carla');
    const b = await signUp('dirk');
    const deck = (await http().get('/decks').set('Authorization', a)).body[0];
    await http().get(`/decks/${deck._id}`).set('Authorization', b).expect(404);
    await http()
      .get(`/decks/${deck._id}/cards`)
      .set('Authorization', b)
      .expect(404);
  });

  it('adds a word with an image, rejects bad input, exports and imports', async () => {
    const auth = await signUp('emma');
    const created = await http()
      .post('/decks')
      .set('Authorization', auth)
      .send({ name: 'My words' })
      .expect(201);
    const id = created.body._id;
    await http()
      .post(`/decks/${id}/cards`)
      .set('Authorization', auth)
      .send({ german: 'Katze', article: 'die', meaning: 'cat', image: PNG })
      .expect(201);
    await http()
      .post(`/decks/${id}/cards`)
      .set('Authorization', auth)
      .send({ german: 'Hund', article: 'dem', meaning: 'dog' })
      .expect(400);
    await http()
      .post(`/decks/${id}/cards`)
      .set('Authorization', auth)
      .send({ german: 'Hund', meaning: 'dog', image: 'javascript:alert(1)' })
      .expect(400);

    const exported = await http()
      .get(`/decks/${id}/export`)
      .set('Authorization', auth)
      .expect(200);
    expect(exported.body.format).toBe('deutsch-karten-deck');
    expect(exported.body.cards).toEqual([
      expect.objectContaining({ german: 'Katze', article: 'die', image: PNG }),
    ]);

    const other = await signUp('felix');
    const imported = await http()
      .post('/decks/import')
      .set('Authorization', other)
      .send(exported.body)
      .expect(201);
    expect(imported.body.imported).toBe(1);
    const cards = await http()
      .get(`/decks/${imported.body._id}/cards`)
      .set('Authorization', other)
      .expect(200);
    expect(cards.body[0]).toMatchObject({
      german: 'Katze',
      image: PNG,
      box: 0,
    });
  });

  it('keeps up to three examples per word and reads the old single-example format', async () => {
    const auth = await signUp('wilma');
    const deck = await http().post('/decks').set('Authorization', auth).send({ name: 'Examples' }).expect(201);
    const url = `/decks/${deck.body._id}/cards`;
    const ex = (n: number) => ({ text: `Satz ${n}.`, translation: `Sentence ${n}.` });
    const card = await http()
      .post(url)
      .set('Authorization', auth)
      .send({ german: 'Satz', meaning: 'sentence', examples: [ex(1), { text: '  ' }, ex(2)] })
      .expect(201);
    expect(card.body.examples).toEqual([ex(1), ex(2)]);
    await http()
      .post(url)
      .set('Authorization', auth)
      .send({ german: 'zu viel', meaning: 'too much', examples: [ex(1), ex(2), ex(3), ex(4)] })
      .expect(400);

    // Editing other fields keeps the examples; sending a list replaces them.
    const renamed = await http()
      .patch(`/cards/${card.body._id}`)
      .set('Authorization', auth)
      .send({ meaning: 'sentence, clause' })
      .expect(200);
    expect(renamed.body.examples).toEqual([ex(1), ex(2)]);
    const edited = await http()
      .patch(`/cards/${card.body._id}`)
      .set('Authorization', auth)
      .send({ examples: [ex(3), ex(2), ex(1)] })
      .expect(200);
    expect(edited.body.examples).toEqual([ex(3), ex(2), ex(1)]);
    expect(edited.body).not.toHaveProperty('example');

    // Old export files with example / exampleTranslation still import.
    const imported = await http()
      .post('/decks/import')
      .set('Authorization', auth)
      .send({
        format: 'deutsch-karten-deck',
        deck: { name: 'Old file' },
        cards: [
          { german: 'Hund', meaning: 'dog', example: 'Der Hund bellt.', exampleTranslation: 'The dog barks.' },
          { german: 'Katze', meaning: 'cat', examples: [ex(1)] },
          { german: 'Maus', meaning: 'mouse' },
        ],
      })
      .expect(201);
    const cards = await http().get(`/decks/${imported.body._id}/cards`).set('Authorization', auth).expect(200);
    expect(cards.body.map((c: { examples: unknown }) => c.examples)).toEqual([
      [{ text: 'Der Hund bellt.', translation: 'The dog barks.' }],
      [ex(1)],
      [],
    ]);
    const exported = await http().get(`/decks/${imported.body._id}/export`).set('Authorization', auth).expect(200);
    expect(exported.body.cards[0]).toEqual(
      expect.objectContaining({ german: 'Hund', examples: [{ text: 'Der Hund bellt.', translation: 'The dog barks.' }] }),
    );
    expect(exported.body.cards[0]).not.toHaveProperty('example');

    // Cards saved before this change are moved to the new format on startup.
    const raw = app.get<Connection>(getConnectionToken()).collection('cards');
    const old = await raw.insertOne({
      deck: new Types.ObjectId(imported.body._id), owner: (await raw.findOne({ german: 'Hund' }))!.owner,
      german: 'Brot', meaning: 'bread', example: ' Ich kaufe Brot. ', exampleTranslation: 'I buy bread.',
    });
    await app.get(CardsService).onModuleInit();
    const moved = await raw.findOne({ _id: old.insertedId });
    expect(moved).toMatchObject({ examples: [{ text: 'Ich kaufe Brot.', translation: 'I buy bread.' }] });
    expect(moved).not.toHaveProperty('example');
  });

  it('pages, searches and fetches cards by id', async () => {
    const auth = await signUp('greta');
    const deck = (await http().get('/decks').set('Authorization', auth))
      .body[0];
    const page1 = await http()
      .get(`/decks/${deck._id}/cards?limit=10`)
      .set('Authorization', auth)
      .expect(200);
    expect(page1.body.items).toHaveLength(10);
    expect(page1.body.total).toBe(deck.totalCards);
    const last = await http()
      .get(`/decks/${deck._id}/cards?limit=10&page=4`)
      .set('Authorization', auth)
      .expect(200);
    expect(last.body.items).toHaveLength(deck.totalCards - 30);
    expect(last.body.items[0]._id).not.toBe(page1.body.items[0]._id);

    const found = await http()
      .get(
        `/decks/${deck._id}/cards?limit=10&search=${encodeURIComponent('mädch')}`,
      )
      .set('Authorization', auth)
      .expect(200);
    expect(found.body.items.map((c: { german: string }) => c.german)).toEqual([
      'Mädchen',
    ]);

    const ids = page1.body.items.slice(0, 2).map((c: { _id: string }) => c._id);
    const byId = await http()
      .get(`/decks/${deck._id}/cards?ids=${ids.join(',')}`)
      .set('Authorization', auth)
      .expect(200);
    expect(byId.body.map((c: { _id: string }) => c._id).sort()).toEqual(
      [...ids].sort(),
    );
  });

  it('deletes a deck with its cards, only for its owner', async () => {
    const auth = await signUp('hanna');
    const other = await signUp('ida');
    const deck = (await http().get('/decks').set('Authorization', auth))
      .body[0];
    await http()
      .delete(`/decks/${deck._id}`)
      .set('Authorization', other)
      .expect(404);
    await http()
      .delete(`/decks/${deck._id}`)
      .set('Authorization', auth)
      .expect(200);
    await http()
      .get(`/decks/${deck._id}`)
      .set('Authorization', auth)
      .expect(404);
    const decks = await http()
      .get('/decks')
      .set('Authorization', auth)
      .expect(200);
    expect(decks.body).toHaveLength(0);
    const cards = await app
      .get<Connection>(getConnectionToken())
      .collection('cards')
      .countDocuments({ deck: new Types.ObjectId(deck._id) });
    expect(cards).toBe(0);
  });

  it('records answers, flags difficult words and studies them alone', async () => {
    const auth = await signUp('jonas');
    const deck = (await http().get('/decks').set('Authorization', auth)).body[0];
    const [a, b] = (
      await http().get(`/decks/${deck._id}/study?limit=2`).set('Authorization', auth)
    ).body;

    await http().post(`/cards/${a._id}/review`).set('Authorization', auth).send({ known: false });
    const res = await http()
      .post(`/cards/${a._id}/review`)
      .set('Authorization', auth)
      .send({ known: true })
      .expect(201);
    expect(res.body).toMatchObject({ reviewCount: 2, correctCount: 1, wrongCount: 1 });
    expect(res.body.results.map((r: { known: boolean }) => r.known)).toEqual([false, true]);

    await http()
      .patch(`/cards/${b._id}`)
      .set('Authorization', auth)
      .send({ difficult: true })
      .expect(200);
    const hard = await http()
      .get(`/decks/${deck._id}/study?mode=difficult`)
      .set('Authorization', auth)
      .expect(200);
    expect(hard.body.map((c: { _id: string }) => c._id)).toEqual([b._id]);
    const listed = await http()
      .get(`/decks/${deck._id}/cards?difficult=true&limit=10`)
      .set('Authorization', auth)
      .expect(200);
    expect(listed.body.total).toBe(1);
    const summary = (await http().get('/decks').set('Authorization', auth)).body[0];
    expect(summary.difficultCards).toBe(1);
  });

  it('slips at most 8 often-missed words into a normal batch', async () => {
    const auth = await signUp('karl');
    const deck = (await http().get('/decks').set('Authorization', auth)).body[0];
    const cards = app.get<Connection>(getConnectionToken()).collection('cards');
    const deckId = new Types.ObjectId(deck._id);
    // Every card was missed every time, but none is due: only mixed-in words can show.
    await cards.updateMany(
      { deck: deckId },
      { $set: { reviewCount: 4, wrongCount: 4, dueAt: new Date(Date.now() + 86_400_000) } },
    );
    const missed = await cards.find({ deck: deckId }).limit(10).toArray();
    const queue = await http()
      .get(`/decks/${deck._id}/study?limit=20`)
      .set('Authorization', auth)
      .expect(200);
    expect(queue.body).toHaveLength(8);
    expect(queue.body.every((c: { mixedIn?: boolean }) => c.mixedIn)).toBe(true);

    // Words never missed are never mixed in; due words fill the rest of the batch.
    await cards.updateMany({ deck: deckId }, { $set: { wrongCount: 0, dueAt: new Date(0) } });
    await cards.updateMany(
      { _id: { $in: missed.slice(0, 3).map((c) => c._id) } },
      { $set: { wrongCount: 4, dueAt: new Date(Date.now() + 86_400_000) } },
    );
    // Missed 1 in 4 (25%) is under the 30% bar, so these never come back early.
    await cards.updateMany(
      { _id: { $in: missed.slice(3, 10).map((c) => c._id) } },
      { $set: { wrongCount: 1, dueAt: new Date(Date.now() + 86_400_000) } },
    );
    const mixed = await http()
      .get(`/decks/${deck._id}/study?limit=20`)
      .set('Authorization', auth)
      .expect(200);
    expect(mixed.body).toHaveLength(20);
    const notDue = new Set(missed.slice(3, 10).map((c) => c._id.toString()));
    expect(mixed.body.some((c: { _id: string }) => notDue.has(c._id))).toBe(false);
    expect(mixed.body.filter((c: { mixedIn?: boolean }) => c.mixedIn)).toHaveLength(3);
    expect(mixed.body[0].mixedIn).toBeFalsy();
  });

  it('keeps each user\'s AI key private and draws with their chosen AI', async () => {
    const auth = await signUp('lena');
    const word = { german: 'Hund', article: 'der', meaning: 'dog' };
    const fresh = await http().get('/profile').set('Authorization', auth).expect(200);
    expect(fresh.body).toMatchObject({ username: 'lena', aiProvider: 'gemini', imageGeneration: false });
    await http().post('/cards/generate-image').set('Authorization', auth).send(word).expect(400);

    const saved = await http()
      .patch('/profile')
      .set('Authorization', auth)
      .send({ aiProvider: 'gemini', aiKeys: { gemini: 'AIza-test-key-9876' } })
      .expect(200);
    expect(saved.body.aiKeys).toEqual({ gemini: 'AIz…9876', openai: null, anthropic: null });
    expect(saved.body.imageGeneration).toBe(true);
    const raw = await app
      .get<Connection>(getConnectionToken())
      .collection('users')
      .findOne({ username: 'lena' });
    expect(JSON.stringify(raw)).not.toContain('AIza-test-key');

    const gemini = await http().post('/cards/generate-image').set('Authorization', auth).send(word).expect(200);
    expect(gemini.body.image).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(seen.at(-1)).toMatchObject({ path: '/v1beta/models/gemini-3.5-flash-lite:generateContent', key: 'AIza-test-key-9876' });

    await http()
      .patch('/profile')
      .set('Authorization', auth)
      .send({ aiProvider: 'openai', aiModel: 'gpt-6-luna', aiKeys: { openai: 'sk-openai-5555' } })
      .expect(200);
    await http().post('/cards/generate-image').set('Authorization', auth).send(word).expect(200);
    expect(seen.at(-1)).toMatchObject({ path: '/v1/responses', key: 'Bearer sk-openai-5555', model: 'gpt-6-luna' });

    await http()
      .patch('/profile')
      .set('Authorization', auth)
      .send({ aiProvider: 'anthropic', aiModel: '', aiKeys: { anthropic: 'sk-ant-7777', gemini: '' } })
      .expect(200);
    const claude = await http().post('/cards/generate-image').set('Authorization', auth).send(word).expect(200);
    expect(Buffer.from(claude.body.image.split(',')[1], 'base64').toString()).toContain('<circle');
    expect(seen.at(-1)).toMatchObject({ path: '/v1/messages', key: 'Bearer sk-ant-7777', model: 'claude-opus-5-5' });

    const after = await http().get('/profile').set('Authorization', auth).expect(200);
    expect(after.body.aiKeys.gemini).toBeNull();

    // Pick another saved AI for one request; ask for text fields.
    const fields = await http()
      .post('/cards/generate-fields')
      .set('Authorization', auth)
      .send({ ...word, provider: 'openai', fields: ['example', 'exampleTranslation', 'article'] })
      .expect(200);
    expect(fields.body).toEqual({ example: 'Der Hund schläft.', exampleTranslation: 'The dog is sleeping.', article: 'das' });
    expect(seen.at(-1)).toMatchObject({ path: '/v1/responses', model: 'gpt-6-luna' });
    const three = await http()
      .post('/cards/generate-fields')
      .set('Authorization', auth)
      .send({ ...word, provider: 'openai', otherExamples: ['Der Hund ist alt.'], fields: ['examples'] })
      .expect(200);
    expect(three.body).toEqual({
      examples: [
        { text: 'Der Hund bellt.', translation: 'The dog barks.' },
        { text: 'Ich habe einen Hund.', translation: '' },
        { text: 'A', translation: '' },
      ],
    });
    await http()
      .post('/cards/generate-fields')
      .set('Authorization', auth)
      .send({ ...word, provider: 'gemini', fields: ['example'] })
      .expect(400);
    await http()
      .post('/cards/generate-fields')
      .set('Authorization', auth)
      .send({ ...word, fields: ['german'] })
      .expect(400);

    // Another user has no key and can't use lena's.
    const other = await signUp('mia');
    await http().post('/cards/generate-image').set('Authorization', other).send(word).expect(400);
  });
});
