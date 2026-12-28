import { IsArray, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ChatDto {
  @IsOptional()
  @IsInt()
  conversation_id?: number | null;

  @IsOptional()
  @IsInt()
  edit_message_id?: number;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  document_ids?: number[];

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  message!: string;
}
