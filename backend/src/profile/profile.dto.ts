import { Type } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { AI_PROVIDER_IDS } from '../ai/providers.js';
import type { AiProvider } from '../ai/providers.js';

/** A new key, or "" to remove the saved one. Leaving a field out keeps it. */
export class AiKeysDto {
  @IsOptional() @IsString() @MaxLength(300) gemini?: string;
  @IsOptional() @IsString() @MaxLength(300) openai?: string;
  @IsOptional() @IsString() @MaxLength(300) anthropic?: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsIn(AI_PROVIDER_IDS)
  aiProvider?: AiProvider;

  /** Empty means the provider's default model. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(/^[A-Za-z0-9._:\-/]*$/, { message: 'model can only use letters, digits and . _ : - /' })
  aiModel?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AiKeysDto)
  aiKeys?: AiKeysDto;
}
