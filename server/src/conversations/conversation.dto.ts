import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateConversationDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  title?: string;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class MessageFeedbackDto {
  @IsOptional()
  @IsIn(['up', 'down'])
  feedback!: 'up' | 'down' | null;
}
