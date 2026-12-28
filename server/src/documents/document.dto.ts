import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RenameDocumentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @ApiProperty()
  filename!: string;
}

export class UploadDocumentDto {
  /** Name to show instead of the file's own. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(200)
  @ApiPropertyOptional()
  filename?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  @ApiPropertyOptional()
  shared?: boolean;
}

export class ListDocumentsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @ApiPropertyOptional()
  search?: string;

  @IsOptional()
  @IsIn(['pdf', 'image', 'docx', 'pptx', 'txt'])
  @ApiPropertyOptional()
  type?: 'pdf' | 'image' | 'docx' | 'pptx' | 'txt';
}
