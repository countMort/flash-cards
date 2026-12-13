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
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
