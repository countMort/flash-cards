import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { cardFields, CreateCardDto } from '../cards/card.dto.js';
import { Card } from '../cards/card.schema.js';
import { STARTER_CARDS, STARTER_DECK } from '../seed/starter-deck.js';
import { CreateDeckDto, EXPORT_FORMAT, ImportDeckDto, UpdateDeckDto } from './deck.dto.js';
import { Deck } from './deck.schema.js';

export interface DeckSummary {
  _id: string;
  name: string;
  description: string;
  totalCards: number;
  dueCards: number;
  learnedCards: number;
  difficultCards: number;
}

/** Cards in this box or higher count as "learned". */
const LEARNED_BOX = 3;

const CARD_FIELDS = [
  'german',
  'article',
  'plural',
  'wordType',
  'meaning',
  'examples',
  'image',
] as const;

@Injectable()
export class DecksService {
  constructor(
    @InjectModel(Deck.name) private readonly decks: Model<Deck>,
    @InjectModel(Card.name) private readonly cards: Model<Card>,
  ) {}

  async findAll(owner: string): Promise<DeckSummary[]> {
    const decks = await this.decks.find({ owner }).sort({ createdAt: 1 }).lean();
    const now = new Date();
    const stats = await this.cards.aggregate<{
      _id: Types.ObjectId;
      total: number;
      due: number;
      learned: number;
      difficult: number;
    }>([
      { $match: { owner: new Types.ObjectId(owner) } },
      {
        $group: {
          _id: '$deck',
          total: { $sum: 1 },
          due: { $sum: { $cond: [{ $lte: ['$dueAt', now] }, 1, 0] } },
          learned: { $sum: { $cond: [{ $gte: ['$box', LEARNED_BOX] }, 1, 0] } },
          difficult: { $sum: { $cond: ['$difficult', 1, 0] } },
        },
      },
    ]);
    const byDeck = new Map(stats.map((s) => [s._id.toString(), s]));
    return decks.map((d) => {
      const s = byDeck.get(d._id.toString());
      return {
        _id: d._id.toString(),
        name: d.name,
        description: d.description,
        totalCards: s?.total ?? 0,
        dueCards: s?.due ?? 0,
        learnedCards: s?.learned ?? 0,
        difficultCards: s?.difficult ?? 0,
      };
    });
  }

  /** Finds a deck that belongs to this user, or 404s. */
  async findOne(id: string, owner: string) {
    const deck = isValidObjectId(id) ? await this.decks.findOne({ _id: id, owner }).lean() : null;
    if (!deck) throw new NotFoundException('Deck not found');
    return deck;
  }

  create(dto: CreateDeckDto, owner: string) {
    return this.decks.create({ ...dto, owner });
  }

  async update(id: string, dto: UpdateDeckDto, owner: string) {
    await this.findOne(id, owner);
    return this.decks.findByIdAndUpdate(id, dto, { new: true }).lean();
  }

  async remove(id: string, owner: string) {
    await this.findOne(id, owner);
    await this.cards.deleteMany({ deck: id, owner });
    await this.decks.findByIdAndDelete(id);
    return { deleted: true };
  }

  async export(id: string, owner: string) {
    const deck = await this.findOne(id, owner);
    const cards = await this.cards.find({ deck: id, owner }).sort({ createdAt: 1 }).lean();
    return {
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      deck: { name: deck.name, description: deck.description },
      cards: cards.map((c) => Object.fromEntries(CARD_FIELDS.map((f) => [f, c[f]]))),
    };
  }

  /** Creates a new deck from an exported file. Progress starts fresh. */
  async import(dto: ImportDeckDto, owner: string) {
    if (dto.format && dto.format !== EXPORT_FORMAT) {
      throw new BadRequestException('This file is not a flash card deck export');
    }
    const deck = await this.decks.create({ ...dto.deck, owner });
    await this.insertCards(deck._id, owner, dto.cards);
    return { _id: deck._id.toString(), name: deck.name, imported: dto.cards.length };
  }

  async createStarterDeck(owner: string) {
    const deck = await this.decks.create({ ...STARTER_DECK, owner });
    await this.insertCards(deck._id, owner, STARTER_CARDS);
    return deck;
  }

  private insertCards(deck: Types.ObjectId, owner: string, cards: CreateCardDto[]) {
    return this.cards.insertMany(
      cards.map((c) => ({
        ...cardFields(c),
        article: (c.wordType ?? 'noun') === 'noun' ? (c.article ?? null) : null,
        deck,
        owner,
      })),
    );
  }
}
