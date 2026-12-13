import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Card, CardSchema } from '../cards/card.schema.js';
import { DecksController } from './decks.controller.js';
import { DecksService } from './decks.service.js';
import { Deck, DeckSchema } from './deck.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Deck.name, schema: DeckSchema },
      { name: Card.name, schema: CardSchema },
    ]),
  ],
  controllers: [DecksController],
  providers: [DecksService],
  exports: [DecksService, MongooseModule],
})
export class DecksModule {}
