import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true })
export class User {
  /** Stored lower-case so "Morteza" and "morteza" are the same account. */
  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  username: string;

  /** scrypt hash: "salt:hash", both hex. */
  @Prop({ required: true })
  passwordHash: string;

  /** Which AI draws card pictures: gemini, openai or anthropic. */
  @Prop({ default: 'gemini' })
  aiProvider: string;

  /** Model id for that provider; empty means the provider's default. */
  @Prop({ default: '' })
  aiModel: string;

  /** The user's own API keys, encrypted (see secret-box.ts). Never sent back. */
  @Prop({ type: Object, default: {} })
  aiKeys: Partial<Record<string, string>>;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
