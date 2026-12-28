import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ChatDto {
  @IsOptional()
  @IsInt()
  @ApiPropertyOptional()
  conversation_id?: number | null;

  @IsOptional()
  @IsInt()
  @ApiPropertyOptional()
  edit_message_id?: number;

  /** Course for a new chat; an existing chat keeps its own. */
  @IsOptional()
  @IsInt()
  @ApiPropertyOptional()
  course_id?: number | null;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ApiPropertyOptional()
  document_ids?: number[];

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  @ApiProperty()
  message!: string;
}
