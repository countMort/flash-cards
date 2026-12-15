import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import type { QueryFilter } from 'mongoose';
import { DecksService } from '../decks/decks.service.js';
import { review } from '../srs/leitner.js';
import { cardFields, CreateCardDto, UpdateCardDto } from './card.dto.js';
import { Card, RESULT_HISTORY } from './card.schema.js';
import { LEGACY_EXAMPLE_FILTER, MIGRATE_EXAMPLES_PIPELINE } from './migrate-examples.js';

export interface ListOptions {
  page?: number;
  limit?: number;
  search?: string;
  ids?: string[];
  difficult?: boolean;
}

export type StudyMode = 'due' | 'all' | 'difficult';

/** At most this many earlier-missed words are mixed into a normal batch. */
export const MAX_MIXED_IN = 8;
/** Only words missed more often than this (wrong / answers) are mixed in. */
export const MIN_MISS_RATIO = 0.3;

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class CardsService implements OnModuleInit {
  constructor(
    @InjectModel(Card.name) private readonly cards: Model<Card>,
    private readonly decks: DecksService,
  ) {}

  /** Cards reviewed before wrong answers were counted get their count filled in once. */
  async onModuleInit() {
    await this.cards.updateMany({ wrongCount: { $exists: false } }, [
      { $set: { wrongCount: { $max: [{ $subtract: ['$reviewCount', '$correctCount'] }, 0] } } },
    ], { updatePipeline: true });
    const moved = await this.cards.updateMany(LEGACY_EXAMPLE_FILTER, MIGRATE_EXAMPLES_PIPELINE, {
      updatePipeline: true,
      strict: false,
    });
    if (moved.modifiedCount) {
      new Logger('CardsService').log(`Moved ${moved.modifiedCount} cards to the new examples format`);
    }
  }

  async listForDeck(deckId: string, owner: string, opts: ListOptions = {}) {
    await this.decks.findOne(deckId, owner);
    const filter: QueryFilter<Card> = { deck: deckId, owner };
    if (opts.ids) filter._id = { $in: opts.ids.filter((id) => isValidObjectId(id)) };
    if (opts.difficult) filter.difficult = true;
    if (opts.search) {
      const re = new RegExp(escapeRegex(opts.search), 'i');
      filter.$or = [{ german: re }, { meaning: re }, { plural: re }];
    }
    const query = this.cards.find(filter).sort({ createdAt: 1, _id: 1 });
    if (!opts.limit) return query.lean();

    const page = opts.page ?? 1;
    const [items, total] = await Promise.all([
      query.skip((page - 1) * opts.limit).limit(opts.limit).lean(),
      this.cards.countDocuments(filter),
    ]);
    return { items, total, page, limit: opts.limit };
  }

  /**
   * Cards to study now.
   * - `due`: due cards (oldest first), with up to 8 words you got wrong before
   *   slipped in. See `mixInMissed`.
   * - `all`: the whole deck, even when nothing is due.
   * - `difficult`: only words you flagged as difficult.
   */
  async studyQueue(deckId: string, owner: string, limit: number, mode: StudyMode) {
    await this.decks.findOne(deckId, owner);
    const base = { deck: deckId, owner };
    if (mode === 'all') return this.cards.find(base).sort({ dueAt: 1 }).limit(limit).lean();
    if (mode === 'difficult') {
      return this.cards.find({ ...base, difficult: true }).sort({ dueAt: 1 }).limit(limit).lean();
    }

    const missed = await this.mixInMissed(deckId, owner, Math.min(MAX_MIXED_IN, Math.floor(limit / 2)));
    const due = await this.cards
      .find({ ...base, dueAt: { $lte: new Date() }, _id: { $nin: missed.map((c) => c._id) } })
      .sort({ dueAt: 1 })
      .limit(limit - missed.length)
      .lean();
    const queue: (Card & { _id: Types.ObjectId; mixedIn?: boolean })[] = due;
    return spread(queue, missed.map((c) => ({ ...c, mixedIn: true })));
  }

  /**
   * Picks words answered wrong before, to slip into a batch.
   * Only words with a wrong-answer ratio (wrong / answers) above 30% count.
   * Each of those gets in with a chance equal to its ratio, so a word you
   * always miss shows up almost every time and one you miss 1 in 3 times
   * about a third of the time. If more than `max` get
   * in, the ones kept are a weighted random sample (Efraimidis–Spirakis:
   * smallest -ln(u) / weight wins), so higher ratios still win more often.
   * Runs as one aggregation over the deck's missed words only, using the
   * { deck, wrongCount } index.
   */
  private async mixInMissed(deckId: string, owner: string, max: number) {
    if (max <= 0) return [];
    const ratio = { $divide: ['$wrongCount', { $max: ['$reviewCount', 1] }] };
    return this.cards.aggregate<Card & { _id: Types.ObjectId }>([
      {
        $match: {
          deck: new Types.ObjectId(deckId),
          owner: new Types.ObjectId(owner),
          wrongCount: { $gt: 0 },
        },
      },
      { $addFields: { _ratio: ratio, _u: { $rand: {} } } },
      {
        $match: {
          $expr: { $and: [{ $gt: ['$_ratio', MIN_MISS_RATIO] }, { $lt: ['$_u', '$_ratio'] }] },
        },
      },
      {
        $addFields: {
          _key: { $divide: [{ $multiply: [-1, { $ln: { $max: [{ $rand: {} }, 1e-12] } }] }, '$_ratio'] },
        },
      },
      { $sort: { _key: 1 } },
      { $limit: max },
      { $project: { _ratio: 0, _u: 0, _key: 0 } },
    ]);
  }

  async create(deckId: string, dto: CreateCardDto, owner: string) {
    await this.decks.findOne(deckId, owner);
    return this.cards.create({ ...cardFields(dto), article: normalizeArticle(dto), deck: deckId, owner });
  }

  async findOne(id: string, owner: string) {
    const card = isValidObjectId(id) ? await this.cards.findOne({ _id: id, owner }) : null;
    if (!card) throw new NotFoundException('Card not found');
    return card;
  }

  async update(id: string, dto: UpdateCardDto, owner: string) {
    const card = await this.findOne(id, owner);
    card.set(cardFields(dto));
    card.article = normalizeArticle({ wordType: card.wordType, article: card.article });
    return card.save();
  }

  async remove(id: string, owner: string) {
    await this.findOne(id, owner);
    await this.cards.findByIdAndDelete(id);
    return { deleted: true };
  }

  async review(id: string, known: boolean, owner: string) {
    const card = await this.findOne(id, owner);
    const now = new Date();
    const next = review(card.box, known, now);
    card.box = next.box;
    card.dueAt = next.dueAt;
    card.lastReviewedAt = now;
    card.reviewCount += 1;
    if (known) card.correctCount += 1;
    else card.wrongCount += 1;
    card.results = [...card.results, { at: now, known }].slice(-RESULT_HISTORY);
    return card.save();
  }
}

/** Only nouns carry an article. */
function normalizeArticle(dto: Pick<CreateCardDto, 'article' | 'wordType'>) {
  const isNoun = (dto.wordType ?? 'noun') === 'noun';
  return isNoun ? (dto.article ?? null) : null;
}

/** Places `extra` at random positions in `items`, never first. */
export function spread<T>(items: T[], extra: T[], random = Math.random): T[] {
  const out = [...items];
  for (const e of extra) {
    const at = out.length === 0 ? 0 : 1 + Math.floor(random() * out.length);
    out.splice(at, 0, e);
  }
  return out;
}
