import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class TimeZoneDto {
  /** IANA name such as Asia/Karachi, so "today" matches the student's day. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  tz?: string;
}

export class CreateExamDto extends TimeZoneDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  title!: string;

  @ApiProperty({ example: '2027-01-15' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'exam_date must be YYYY-MM-DD' })
  exam_date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  course_id?: number | null;
}

export class UpdateTaskDto {
  @ApiProperty()
  @IsBoolean()
  done!: boolean;
}
