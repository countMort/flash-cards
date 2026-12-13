import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { CreateCardDto, ReviewCardDto, UpdateCardDto } from './card.dto.js';
import { CardsService } from './cards.service.js';

@Controller()
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get('decks/:deckId/cards')
  list(@Param('deckId') deckId: string, @CurrentUser() user: AuthUser) {
    return this.cards.listForDeck(deckId, user.id);
  }

  @Get('decks/:deckId/study')
  study(
    @Param('deckId') deckId: string,
    @CurrentUser() user: AuthUser,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('all', new DefaultValuePipe(false), ParseBoolPipe) all: boolean,
  ) {
    return this.cards.studyQueue(deckId, user.id, Math.min(Math.max(limit, 1), 200), all);
  }

  @Post('decks/:deckId/cards')
  create(
    @Param('deckId') deckId: string,
    @Body() dto: CreateCardDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cards.create(deckId, dto, user.id);
  }

  @Patch('cards/:id')
  update(@Param('id') id: string, @Body() dto: UpdateCardDto, @CurrentUser() user: AuthUser) {
    return this.cards.update(id, dto, user.id);
  }

  @Delete('cards/:id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.cards.remove(id, user.id);
  }

  @Post('cards/:id/review')
  review(@Param('id') id: string, @Body() dto: ReviewCardDto, @CurrentUser() user: AuthUser) {
    return this.cards.review(id, dto.known, user.id);
  }
}
