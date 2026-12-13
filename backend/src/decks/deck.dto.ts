import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateCardDto } from '../cards/card.dto.js';

export class CreateDeckDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateDeckDto extends PartialType(CreateDeckDto) {}

export const EXPORT_FORMAT = 'deutsch-karten-deck';

/** The file format used for export and import. */
export class ImportDeckDto {
  @IsOptional()
  @IsString()
  format?: string;

  @ValidateNested()
  @Type(() => CreateDeckDto)
  deck: CreateDeckDto;

  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => CreateCardDto)
  cards: CreateCardDto[];
}
