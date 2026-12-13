import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { DecksService } from '../decks/decks.service.js';
import { review } from '../srs/leitner.js';
import { CreateCardDto, UpdateCardDto } from './card.dto.js';
import { Card } from './card.schema.js';

@Injectable()
export class CardsService {
  constructor(
    @InjectModel(Card.name) private readonly cards: Model<Card>,
    private readonly decks: DecksService,
  ) {}

  async listForDeck(deckId: string, owner: string) {
    await this.decks.findOne(deckId, owner);
    return this.cards.find({ deck: deckId, owner }).sort({ createdAt: 1 }).lean();
  }

  /**
   * Cards to study now. Due cards come first (oldest due first). With
   * `all=true` you can practise the whole deck even when nothing is due.
   */
  async studyQueue(deckId: string, owner: string, limit: number, all: boolean) {
    await this.decks.findOne(deckId, owner);
    const filter = all
      ? { deck: deckId, owner }
      : { deck: deckId, owner, dueAt: { $lte: new Date() } };
    return this.cards.find(filter).sort({ dueAt: 1 }).limit(limit).lean();
  }

  async create(deckId: string, dto: CreateCardDto, owner: string) {
    await this.decks.findOne(deckId, owner);
    return this.cards.create({ ...dto, article: normalizeArticle(dto), deck: deckId, owner });
  }

  async findOne(id: string, owner: string) {
    const card = isValidObjectId(id) ? await this.cards.findOne({ _id: id, owner }) : null;
    if (!card) throw new NotFoundException('Card not found');
    return card;
  }

  async update(id: string, dto: UpdateCardDto, owner: string) {
    const card = await this.findOne(id, owner);
    card.set(dto);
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
    return card.save();
  }
}

/** Only nouns carry an article. */
function normalizeArticle(dto: Pick<CreateCardDto, 'article' | 'wordType'>) {
  const isNoun = (dto.wordType ?? 'noun') === 'noun';
  return isNoun ? (dto.article ?? null) : null;
}
