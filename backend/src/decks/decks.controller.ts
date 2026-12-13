import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/current-user.decorator.js';
import { CreateDeckDto, ImportDeckDto, UpdateDeckDto } from './deck.dto.js';
import { DecksService } from './decks.service.js';

@Controller('decks')
export class DecksController {
  constructor(private readonly decks: DecksService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.decks.findAll(user.id);
  }

  @Post('import')
  import(@Body() dto: ImportDeckDto, @CurrentUser() user: AuthUser) {
    return this.decks.import(dto, user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.decks.findOne(id, user.id);
  }

  @Get(':id/export')
  export(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.decks.export(id, user.id);
  }

  @Post()
  create(@Body() dto: CreateDeckDto, @CurrentUser() user: AuthUser) {
    return this.decks.create(dto, user.id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDeckDto, @CurrentUser() user: AuthUser) {
    return this.decks.update(id, dto, user.id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.decks.remove(id, user.id);
  }
}
