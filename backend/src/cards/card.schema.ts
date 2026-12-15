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

export interface CardExample {
  /** The German sentence. */
  text: string;
  /** Its English translation. */
  translation: string;
}

export const MAX_EXAMPLES = 3;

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

  /** Up to MAX_EXAMPLES example sentences, each with its translation. */
  @Prop({
    type: [
      {
        _id: false,
        text: { type: String, required: true, trim: true },
        translation: { type: String, default: '', trim: true },
      },
    ],
    default: [],
    validate: {
      validator: (v: CardExample[]) => v.length <= MAX_EXAMPLES,
      message: `A word can have at most ${MAX_EXAMPLES} examples`,
    },
  })
  examples: CardExample[];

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

  @Prop({ default: 0 })
  wrongCount: number;

  /** The most recent answers, newest last (at most RESULT_HISTORY). */
  @Prop({
    type: [{ _id: false, at: { type: Date, required: true }, known: { type: Boolean, required: true } }],
    default: [],
  })
  results: CardResult[];

  /** Flagged by the learner as a difficult word. */
  @Prop({ default: false })
  difficult: boolean;
}

export interface CardResult {
  at: Date;
  known: boolean;
}

/** How many past answers each card keeps. */
export const RESULT_HISTORY = 20;

export type CardDocument = HydratedDocument<Card>;
export const CardSchema = SchemaFactory.createForClass(Card);
CardSchema.index({ deck: 1, dueAt: 1 });
CardSchema.index({ deck: 1, wrongCount: 1 });
CardSchema.index({ deck: 1, difficult: 1 });
