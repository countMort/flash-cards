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

  /**
   * Without `limit`, returns every card as an array. With `limit`, returns one
   * page: `{ items, total, page, limit }`. `search` filters by word, plural or
   * meaning; `ids` (comma-separated) fetches specific cards.
   */
  @Get('decks/:deckId/cards')
  list(
    @Param('deckId') deckId: string,
    @CurrentUser() user: AuthUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('search') search?: string,
    @Query('ids') ids?: string,
  ) {
    return this.cards.listForDeck(deckId, user.id, {
      page: Math.max(page, 1),
      limit: limit === undefined ? undefined : Math.min(Math.max(limit, 1), 100),
      search: search?.trim() || undefined,
      ids: ids ? ids.split(',').filter(Boolean).slice(0, 200) : undefined,
    });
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
