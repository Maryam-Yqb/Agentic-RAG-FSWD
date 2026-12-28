import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateConversationDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @ApiPropertyOptional()
  title?: string;

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional()
  pinned?: boolean;

  /** null takes the chat out of its course. */
  @IsOptional()
  @IsInt()
  @ApiPropertyOptional()
  course_id?: number | null;
}

export class CreateConversationDto {
  @IsOptional()
  @IsInt()
  @ApiPropertyOptional()
  course_id?: number;
}

export class MessageFeedbackDto {
  @IsOptional()
  @IsIn(['up', 'down'])
  @ApiPropertyOptional()
  feedback!: 'up' | 'down' | null;
}
