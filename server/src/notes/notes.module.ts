import { BadRequestException, Body, Controller, Delete, Get, Injectable, Module, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { DataSource } from 'typeorm';
import { UserId } from '../auth/auth-user';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class CreateNoteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  document_id?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  /** The highlighted words, if the note marks a passage. */
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  quote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  body?: string;
}

class UpdateNoteDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  body!: string;
}

class ListNotesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  document_id?: number;
}

const COLUMNS = 'n.id, n.document_id, d.filename, n.page, n.quote, n.body, n.created_at';

/** Highlights and notes. They are private, even on shared documents. */
@Injectable()
class NotesService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  list(userId: number, documentId?: number) {
    return this.db.query(
      `SELECT ${COLUMNS} FROM notes n LEFT JOIN documents d ON d.id = n.document_id
       WHERE n.user_id = $1 ${documentId ? 'AND n.document_id = $2' : ''} ORDER BY n.id DESC`,
      documentId ? [userId, documentId] : [userId],
    );
  }

  async create(userId: number, note: CreateNoteDto) {
    if (!note.quote && !note.body) throw new BadRequestException('Write a note or highlight some text');
    if (note.document_id) {
      const rows = await this.db.query('SELECT 1 FROM documents WHERE id = $1 AND (user_id = $2 OR is_shared OR id IN (SELECT class_document_ids($2)))', [
        note.document_id,
        userId,
      ]);
      if (!rows.length) throw new NotFoundException('Document not found');
    }
    const [{ id }] = await this.db.query(
      `INSERT INTO notes (user_id, document_id, page, quote, body) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [userId, note.document_id ?? null, note.page ?? null, note.quote || null, note.body ?? ''],
    );
    return this.get(userId, id);
  }

  async update(userId: number, id: number, body: string) {
    await this.get(userId, id);
    await this.db.query('UPDATE notes SET body = $1 WHERE id = $2', [body, id]);
    return this.get(userId, id);
  }

  async remove(userId: number, id: number) {
    await this.get(userId, id);
    await this.db.query('DELETE FROM notes WHERE id = $1', [id]);
    return { ok: true };
  }

  private async get(userId: number, id: number) {
    const [note] = await this.db.query(
      `SELECT ${COLUMNS} FROM notes n LEFT JOIN documents d ON d.id = n.document_id WHERE n.id = $1 AND n.user_id = $2`,
      [id, userId],
    );
    if (!note) throw new NotFoundException('Note not found');
    return note;
  }
}

@ApiTags('Notes')
@ApiBearerAuth()
@Controller('notes')
@UseGuards(JwtAuthGuard)
class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  list(@UserId() userId: number, @Query() query: ListNotesDto) {
    return this.notes.list(userId, query.document_id);
  }

  @Post()
  create(@UserId() userId: number, @Body() body: CreateNoteDto) {
    return this.notes.create(userId, body);
  }

  @Patch(':id')
  update(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateNoteDto) {
    return this.notes.update(userId, id, body.body);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.notes.remove(userId, id);
  }
}

@Module({ imports: [AuthModule], controllers: [NotesController], providers: [NotesService] })
export class NotesModule {}
