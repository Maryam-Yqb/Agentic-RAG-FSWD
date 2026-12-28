import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { GRADES, Grade } from './schedule';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class GenerateFlashcardsDto {
  @ApiProperty()
  @IsInt()
  document_id!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(20)
  count?: number;
}

export class CreateFlashcardDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  front!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  back!: string;
}

export class UpdateFlashcardDto extends CreateFlashcardDto {}

export class ReviewDto {
  @ApiProperty({ enum: GRADES })
  @IsIn(GRADES)
  grade!: Grade;
}

export class ListFlashcardsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  course_id?: number;
}
