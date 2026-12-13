import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export const ARTICLES = ['der', 'die', 'das'] as const;
export type Article = (typeof ARTICLES)[number];

export const WORD_TYPES = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'phrase',
  'other',
] as const;
export type WordType = (typeof WORD_TYPES)[number];

@Schema({ timestamps: true })
export class Card {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Deck', required: true, index: true })
  deck: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  owner: Types.ObjectId;

  /** The German word, without its article, e.g. "Hund". */
  @Prop({ required: true, trim: true })
  german: string;

  /** Only for nouns. */
  @Prop({ type: String, enum: ARTICLES, default: null })
  article: Article | null;

  @Prop({ default: '', trim: true })
  plural: string;

  @Prop({ type: String, enum: WORD_TYPES, default: 'noun' })
  wordType: WordType;

  /** Meaning in the learner's language. */
  @Prop({ required: true, trim: true })
  meaning: string;

  @Prop({ default: '', trim: true })
  example: string;

  @Prop({ default: '', trim: true })
  exampleTranslation: string;

  /** A data: URL (SVG, PNG, JPEG, WebP or GIF) or an http(s) image URL. */
  @Prop({ default: '' })
  image: string;

  // Spaced repetition state
  @Prop({ default: 0 })
  box: number;

  @Prop({ default: () => new Date(), index: true })
  dueAt: Date;

  @Prop({ type: Date, default: null })
  lastReviewedAt: Date | null;

  @Prop({ default: 0 })
  reviewCount: number;

  @Prop({ default: 0 })
  correctCount: number;
}

export type CardDocument = HydratedDocument<Card>;
export const CardSchema = SchemaFactory.createForClass(Card);
CardSchema.index({ deck: 1, dueAt: 1 });
