import { Module } from '@nestjs/common';
import { DecksModule } from '../decks/decks.module.js';
import { CardsController } from './cards.controller.js';
import { CardsService } from './cards.service.js';
import { FeaturesController } from './features.controller.js';
import { ImageGenService } from './image-gen.service.js';

@Module({
  imports: [DecksModule],
  controllers: [CardsController, FeaturesController],
  providers: [CardsService, ImageGenService],
})
export class CardsModule {}
