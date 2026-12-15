import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// Needs a running MongoDB. Uses a separate database that is dropped afterwards.
process.env.MONGODB_URI =
  process.env.MONGODB_TEST_URI ??
  'mongodb://localhost:27017/german-flashcards-test';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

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

  it('reports image generation as off without an API key', async () => {
    delete process.env.GEMINI_API_KEY;
    const features = await http().get('/features').expect(200);
    expect(features.body).toEqual({ imageGeneration: false });
    const auth = await signUp('lena');
    await http()
      .post('/cards/generate-image')
      .set('Authorization', auth)
      .send({ german: 'Hund', article: 'der', meaning: 'dog' })
      .expect(503);
  });
});
