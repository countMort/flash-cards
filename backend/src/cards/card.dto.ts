import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';
import { ARTICLES, WORD_TYPES } from './card.schema.js';
import type { Article, WordType } from './card.schema.js';
import { AI_PROVIDER_IDS } from '../ai/providers.js';
import type { AiProvider } from '../ai/providers.js';

/** About 2 MB of image once base64-encoded. */
export const MAX_IMAGE_LENGTH = 2_800_000;
export const IMAGE_PATTERN =
  /^(data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+|https?:\/\/[^\s"'<>]+)?$/;

export class CreateCardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  german: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(ARTICLES)
  article?: Article | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  plural?: string;

  @IsOptional()
  @IsIn(WORD_TYPES)
  wordType?: WordType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  meaning: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  example?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  exampleTranslation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_IMAGE_LENGTH, { message: 'image must be smaller than 2 MB' })
  @Matches(IMAGE_PATTERN, {
    message: 'image must be an SVG, PNG, JPEG, WebP or GIF file, or an image link',
  })
  image?: string;

  @IsOptional()
  @IsBoolean()
  difficult?: boolean;
}

export class UpdateCardDto extends PartialType(CreateCardDto) {}

export class ReviewCardDto {
  @IsBoolean()
  known: boolean;
}

export const AI_FIELDS = ['article', 'plural', 'wordType', 'meaning', 'example', 'exampleTranslation'] as const;
export type AiField = (typeof AI_FIELDS)[number];

export class GenerateImageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  german: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(ARTICLES)
  article?: Article | null;

  @IsOptional()
  @IsIn(WORD_TYPES)
  wordType?: WordType;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  meaning?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  example?: string;
}

/** Which AI to use for one request; defaults to the profile's choice. */
export class AiChoiceDto extends GenerateImageDto {
  @IsOptional()
  @IsIn(AI_PROVIDER_IDS)
  provider?: AiProvider;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[A-Za-z0-9._:\-/]*$/)
  model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  exampleTranslation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  plural?: string;
}

export class GenerateFieldsDto extends AiChoiceDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(AI_FIELDS, { each: true })
  fields: AiField[];
}
