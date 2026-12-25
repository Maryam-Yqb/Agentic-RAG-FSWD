import { IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ChatDto {
  @IsOptional()
  @IsInt()
  conversation_id?: number | null;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  message!: string;
}
