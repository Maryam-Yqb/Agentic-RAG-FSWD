import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateQuizDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Select at least one document' })
  @ArrayMaxSize(10)
  @Type(() => Number)
  @IsInt({ each: true })
  @ApiProperty()
  document_ids!: number[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(3)
  @Max(10)
  count = 5;
}

export class SubmitQuizDto {
  @IsArray()
  @ArrayMinSize(1)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(3, { each: true })
  @ApiProperty()
  answers!: number[];
}

export class CreateBookmarkDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @ApiPropertyOptional()
  message_id?: number;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  @ApiProperty()
  question!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  @ApiProperty()
  answer!: string;

  @IsOptional()
  @IsString()
  @ApiPropertyOptional()
  citations?: string;
}
