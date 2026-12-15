import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  ValidateNested,
} from 'class-validator';
import { ARTICLES, MAX_EXAMPLES, WORD_TYPES } from './card.schema.js';
import type { Article, CardExample, WordType } from './card.schema.js';
import { AI_PROVIDER_IDS } from '../ai/providers.js';
import type { AiProvider } from '../ai/providers.js';

/** About 2 MB of image once base64-encoded. */
export const MAX_IMAGE_LENGTH = 2_800_000;
export const IMAGE_PATTERN =
  /^(data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]+|https?:\/\/[^\s"'<>]+)?$/;

export class ExampleDto {
  @IsString()
  @MaxLength(300)
  text: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  translation?: string;
}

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

  /** Up to three example sentences with their translations. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_EXAMPLES, { message: `a word can have at most ${MAX_EXAMPLES} examples` })
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples?: ExampleDto[];

  /** Old single-example format, still accepted (e.g. in old export files). */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  example?: string;

  /** Old single-example format, still accepted. */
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

/**
 * Turns card input into what is stored: blank examples are dropped and the
 * old `example` / `exampleTranslation` fields become the first example.
 * `examples` stays undefined when the input says nothing about examples.
 */
export function cardFields<T extends Partial<CreateCardDto>>(dto: T) {
  const { example, exampleTranslation, examples, ...rest } = dto;
  let list: CardExample[] | undefined;
  if (examples) {
    list = examples
      .map((e) => ({ text: e.text.trim(), translation: (e.translation ?? '').trim() }))
      .filter((e) => e.text);
  } else if (example !== undefined) {
    list = example.trim() ? [{ text: example.trim(), translation: (exampleTranslation ?? '').trim() }] : [];
  }
  return list ? { ...rest, examples: list.slice(0, MAX_EXAMPLES) } : rest;
}

export class ReviewCardDto {
  @IsBoolean()
  known: boolean;
}

/**
 * `example` writes one new sentence (plus `exampleTranslation`), `exampleTranslation`
 * translates the sentence sent as `example`, and `examples` writes a full set of three.
 */
export const AI_FIELDS = [
  'article',
  'plural',
  'wordType',
  'meaning',
  'example',
  'exampleTranslation',
  'examples',
] as const;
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

  /** The word's other example sentences, so a new one is different. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_EXAMPLES)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  otherExamples?: string[];
}

export class GenerateFieldsDto extends AiChoiceDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(AI_FIELDS, { each: true })
  fields: AiField[];
}
