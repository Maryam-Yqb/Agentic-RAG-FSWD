import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export const COURSE_COLORS = ['indigo', 'emerald', 'amber', 'rose', 'sky', 'violet'] as const;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateCourseDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  @ApiProperty()
  name!: string;

  @IsOptional()
  @IsIn(COURSE_COLORS)
  @ApiPropertyOptional()
  color?: string;
}

export class UpdateCourseDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  @ApiPropertyOptional()
  name?: string;

  @IsOptional()
  @IsIn(COURSE_COLORS)
  @ApiPropertyOptional()
  color?: string;
}

export class CourseDocumentsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @ApiProperty()
  document_ids!: number[];
}
