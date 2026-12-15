import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/user.schema.js';
import { DecksModule } from '../decks/decks.module.js';
import { CardsController } from './cards.controller.js';
import { CardsService } from './cards.service.js';
import { ImageGenService } from './image-gen.service.js';

@Module({
  imports: [DecksModule, MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  controllers: [CardsController],
  providers: [CardsService, ImageGenService],
})
export class CardsModule {}
