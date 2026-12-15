import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/current-user.decorator.js';
import {
  AiChoiceDto,
  CreateCardDto,
  GenerateFieldsDto,
  ReviewCardDto,
  UpdateCardDto,
} from './card.dto.js';
import { CardsService } from './cards.service.js';
import type { StudyMode } from './cards.service.js';
import { ImageGenService } from './image-gen.service.js';

@Controller()
export class CardsController {
  constructor(
    private readonly cards: CardsService,
    private readonly images: ImageGenService,
  ) {}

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
    @Query('difficult', new DefaultValuePipe(false), ParseBoolPipe) difficult?: boolean,
  ) {
    return this.cards.listForDeck(deckId, user.id, {
      page: Math.max(page, 1),
      limit: limit === undefined ? undefined : Math.min(Math.max(limit, 1), 100),
      search: search?.trim() || undefined,
      ids: ids ? ids.split(',').filter(Boolean).slice(0, 200) : undefined,
      difficult,
    });
  }

  @Get('decks/:deckId/study')
  study(
    @Param('deckId') deckId: string,
    @CurrentUser() user: AuthUser,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('all', new DefaultValuePipe(false), ParseBoolPipe) all: boolean,
    @Query('mode') mode?: string,
  ) {
    const m: StudyMode = mode === 'all' || mode === 'difficult' ? mode : all ? 'all' : 'due';
    return this.cards.studyQueue(deckId, user.id, Math.min(Math.max(limit, 1), 200), m);
  }

  /** Draws a picture for a word with the user's own AI (see profile). Returns `{ image }` as a data URL. */
  @Post('cards/generate-image')
  @HttpCode(200)
  generateImage(@Body() dto: AiChoiceDto, @CurrentUser() user: AuthUser) {
    return this.images.generate(dto, user.id);
  }

  /** Writes fields such as the example sentence and its translation with AI. */
  @Post('cards/generate-fields')
  @HttpCode(200)
  generateFields(@Body() dto: GenerateFieldsDto, @CurrentUser() user: AuthUser) {
    return this.images.generateFields(dto, dto.fields, user.id);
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
