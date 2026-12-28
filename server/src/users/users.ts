import { ApiBearerAuth, ApiTags, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { QueryFailedError, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser, CurrentUser } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { Role, User } from '../database/entities';
import { DOCX_MIME, PPTX_MIME } from '../documents/extraction.service';

const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,32}$/;
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)/;
const UNIQUE_VIOLATION = '23505';
const isUniqueViolation = (e: unknown) =>
  e instanceof QueryFailedError && (e.driverError as { code?: string }).code === UNIQUE_VIOLATION;

export class RoleDto {
  @IsEnum(Role)
  @ApiProperty()
  role!: Role;
}

export class BlockDto {
  @IsBoolean()
  @ApiProperty()
  blocked!: boolean;
}

export class CreateUserDto {
  @Matches(USERNAME_PATTERN, { message: 'Username must be 3-32 letters, numbers, dots, dashes or underscores' })
  @ApiProperty()
  username!: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must be at most 72 characters' })
  @Matches(PASSWORD_PATTERN, { message: 'Password must include a letter and a number' })
  @ApiProperty()
  password!: string;

  @IsEnum(Role)
  @ApiProperty()
  role!: Role;
}

export class AdminDeleteUserDto {
  @IsString()
  @MinLength(1, { message: 'Type the username to confirm' })
  @ApiProperty()
  username!: string;
}

export class PageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;
}

export class AnalyticsDto {
  @IsOptional()
  @Type(() => Number)
  @IsIn([7, 30, 90])
  @ApiPropertyOptional()
  days = 30;
}

export class FeedbackPageDto extends PageDto {
  @IsOptional()
  @IsIn(['up', 'down'])
  @ApiPropertyOptional()
  feedback?: 'up' | 'down';
}

const toUser = (u: User) => ({
  id: u.id,
  username: u.username,
  role: u.role,
  is_blocked: u.isBlocked,
  created_at: u.createdAt,
});

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly audit: AuditService,
  ) {}

  async list() {
    return (await this.users.find({ order: { id: 'ASC' } })).map(toUser);
  }

  async createUser(actor: AuthUser, dto: CreateUserDto) {
    const existing = await this.users
      .createQueryBuilder('u')
      .where('LOWER(u.username) = LOWER(:username)', { username: dto.username })
      .getOne();
    if (existing) throw new BadRequestException('Username already taken');

    try {
      const hashedPassword = await bcrypt.hash(dto.password, 12);
      const created = await this.users.manager.transaction(async (manager) => {
        const saved = await manager.save(
          manager.create(User, { username: dto.username, role: dto.role, hashedPassword }),
        );
        await this.audit.record(manager, actor, {
          action: 'create',
          entityType: 'user',
          entityId: saved.id,
          details: `${saved.username} (${saved.role})`,
        });
        return saved;
      });
      return toUser(created);
    } catch (e) {
      if (isUniqueViolation(e)) throw new BadRequestException('Username already taken');
      throw e;
    }
  }

  async setRole(actor: AuthUser, id: number, role: Role) {
    // guarantees there is always at least one admin left
    if (actor.id === id) throw new BadRequestException('You cannot change your own role');
    return this.users.manager.transaction(async (manager) => {
      const user = await manager.findOneBy(User, { id });
      if (!user) throw new NotFoundException('User not found');
      if (user.role !== role) {
        const details = `${user.username}: ${user.role} -> ${role}`;
        user.role = role;
        await manager.save(user);
        await this.audit.record(manager, actor, { action: 'update', entityType: 'user', entityId: id, details });
      }
      return toUser(user);
    });
  }

  async setBlocked(actor: AuthUser, id: number, blocked: boolean) {
    if (actor.id === id) throw new BadRequestException('You cannot block your own account');
    return this.users.manager.transaction(async (manager) => {
      const user = await manager.findOneBy(User, { id });
      if (!user) throw new NotFoundException('User not found');
      if (user.isBlocked !== blocked) {
        user.isBlocked = blocked;
        await manager.save(user);
        await this.audit.record(manager, actor, {
          action: 'update',
          entityType: 'user',
          entityId: id,
          details: `${user.username}: ${blocked ? 'blocked' : 'unblocked'}`,
        });
      }
      return toUser(user);
    });
  }

  async deleteUser(actor: AuthUser, id: number, confirmUsername: string) {
    if (actor.id === id) throw new BadRequestException('You cannot delete your own account');
    await this.users.manager.transaction(async (manager) => {
      const user = await manager.findOneBy(User, { id });
      if (!user) throw new NotFoundException('User not found');
      if (confirmUsername !== user.username) {
        throw new BadRequestException('Username confirmation does not match');
      }
      if (user.role === Role.Admin) {
        const [{ count }] = await manager.query<{ count: string }[]>(
          `SELECT COUNT(*)::text AS count FROM users WHERE role = $1 AND id != $2`,
          [Role.Admin, user.id],
        );
        if (Number(count) === 0) {
          throw new BadRequestException('Cannot delete the last admin account');
        }
      }

      await this.audit.record(manager, actor, {
        action: 'delete',
        entityType: 'user',
        entityId: user.id,
        details: user.username,
      });

      await manager.query('UPDATE documents SET user_id = NULL WHERE user_id = $1 AND is_shared = true', [user.id]);
      await manager.query('DELETE FROM documents WHERE user_id = $1 AND is_shared = false', [user.id]);
      await manager.query('DELETE FROM conversations WHERE user_id = $1', [user.id]);
      await manager.query('DELETE FROM users WHERE id = $1', [user.id]);
    });
    return { ok: true };
  }

  async stats() {
    const manager = this.users.manager;
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setUTCDate(start.getUTCDate() - 6);

    const [
      userCounts,
      docCounts,
      chatCounts,
      msgCounts,
      feedbackCounts,
      docTypeRows,
      docDailyRows,
      msgDailyRows,
    ] = await Promise.all([
      manager.query<{ total: number; admins: number; blocked: number }[]>(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE role = 'admin')::int AS admins,
           COUNT(*) FILTER (WHERE is_blocked = true)::int AS blocked
         FROM users`,
      ),
      manager.query<{ total: number; shared: number }[]>(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE is_shared = true)::int AS shared
         FROM documents`,
      ),
      manager.query<{ total: number }[]>(`SELECT COUNT(*)::int AS total FROM conversations`),
      manager.query<{ total: number }[]>(`SELECT COUNT(*)::int AS total FROM messages WHERE role = 'user'`),
      manager.query<{ up: number; down: number }[]>(
        `SELECT
           COUNT(*) FILTER (WHERE feedback = 'up')::int AS up,
           COUNT(*) FILTER (WHERE feedback = 'down')::int AS down
         FROM messages`,
      ),
      manager.query<{ mime_type: string; count: number }[]>(
        `SELECT mime_type, COUNT(*)::int AS count FROM documents GROUP BY mime_type`,
      ),
      manager.query<{ day: string; count: number }[]>(
        `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
         FROM documents WHERE created_at >= $1 GROUP BY day`,
        [start.toISOString()],
      ),
      manager.query<{ day: string; count: number }[]>(
        `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
         FROM messages WHERE role = 'user' AND created_at >= $1 GROUP BY day`,
        [start.toISOString()],
      ),
    ]);

    const docByDay = new Map(docDailyRows.map((r) => [r.day, r.count]));
    const msgByDay = new Map(msgDailyRows.map((r) => [r.day, r.count]));
    const daily = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      const date = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      const documents = docByDay.get(date) ?? 0;
      const messages = msgByDay.get(date) ?? 0;
      return { date, label, documents, messages, total: documents + messages };
    });

    const typeCounts = { pdf: 0, docx: 0, pptx: 0, txt: 0, image: 0 };
    for (const row of docTypeRows) {
      if (row.mime_type === 'application/pdf') typeCounts.pdf += row.count;
      else if (row.mime_type === DOCX_MIME) typeCounts.docx += row.count;
      else if (row.mime_type === PPTX_MIME) typeCounts.pptx += row.count;
      else if (row.mime_type === 'text/plain') typeCounts.txt += row.count;
      else if (row.mime_type.startsWith('image/')) typeCounts.image += row.count;
    }

    return {
      totals: {
        users: userCounts[0]?.total ?? 0,
        admins: userCounts[0]?.admins ?? 0,
        blocked_users: userCounts[0]?.blocked ?? 0,
        documents: docCounts[0]?.total ?? 0,
        shared_documents: docCounts[0]?.shared ?? 0,
        conversations: chatCounts[0]?.total ?? 0,
        messages: msgCounts[0]?.total ?? 0,
        feedback_up: feedbackCounts[0]?.up ?? 0,
        feedback_down: feedbackCounts[0]?.down ?? 0,
      },
      daily,
      document_types: typeCounts,
    };
  }

  /** Counts only: nothing here says what any one person asked or uploaded. */
  async analytics(days: number) {
    const manager = this.users.manager;
    const daily = await manager.query<
      { date: string; active: number; questions: number; uploads: number; signups: number }[]
    >(
      `WITH days AS (
         SELECT generate_series((now() AT TIME ZONE 'UTC')::date - ($1::int - 1), (now() AT TIME ZONE 'UTC')::date, '1 day')::date AS day
       ), events AS (
         SELECT c.user_id, m.created_at AS at, 'question' AS kind
           FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE m.role = 'user'
         UNION ALL SELECT user_id, created_at, 'upload' FROM documents
         UNION ALL SELECT id, created_at, 'signup' FROM users
         UNION ALL SELECT user_id, completed_at, 'quiz' FROM quizzes WHERE completed_at IS NOT NULL
         UNION ALL SELECT user_id, reviewed_at, 'review' FROM flashcard_reviews
       )
       SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
         COUNT(DISTINCT e.user_id) FILTER (WHERE e.kind <> 'signup')::int AS active,
         COUNT(*) FILTER (WHERE e.kind = 'question')::int AS questions,
         COUNT(*) FILTER (WHERE e.kind = 'upload')::int AS uploads,
         COUNT(*) FILTER (WHERE e.kind = 'signup')::int AS signups
       FROM days d LEFT JOIN events e ON (e.at AT TIME ZONE 'UTC')::date = d.day
       GROUP BY d.day ORDER BY d.day`,
      [days],
    );
    const [features] = await manager.query<Record<string, number>[]>(
      `SELECT
         (SELECT COUNT(*) FROM quizzes)::int AS quizzes,
         (SELECT COUNT(*) FROM flashcards)::int AS flashcards,
         (SELECT COUNT(*) FROM flashcard_reviews)::int AS flashcard_reviews,
         (SELECT COUNT(*) FROM courses)::int AS courses,
         (SELECT COUNT(*) FROM exams)::int AS exams,
         (SELECT COUNT(*) FROM classrooms)::int AS classrooms,
         (SELECT COUNT(*) FROM bookmarks)::int AS bookmarks`,
    );
    return { days, daily, features };
  }

  async feedbackList(limit: number, offset: number, feedback?: 'up' | 'down') {
    const manager = this.users.manager;
    const whereClause = feedback
      ? `m.role = 'assistant' AND m.feedback = $1`
      : `m.role = 'assistant' AND m.feedback IS NOT NULL`;
    const filterParams = feedback ? [feedback] : [];

    const [{ count }] = await manager.query<{ count: string }[]>(
      `SELECT COUNT(*)::text AS count FROM messages m WHERE ${whereClause}`,
      filterParams,
    );

    const rows = await manager.query<
      {
        id: number;
        feedback: 'up' | 'down';
        answer: string;
        question: string | null;
        username: string;
        created_at: Date;
      }[]
    >(
      `SELECT
         m.id,
         m.feedback,
         m.content AS answer,
         (
           SELECT q.content
           FROM messages q
           WHERE q.conversation_id = m.conversation_id
             AND q.id < m.id
             AND q.role = 'user'
           ORDER BY q.id DESC
           LIMIT 1
         ) AS question,
         u.username,
         m.created_at
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       JOIN users u ON u.id = c.user_id
       WHERE ${whereClause}
       ORDER BY m.id DESC
       LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2}`,
      [...filterParams, limit, offset],
    );

    return {
      total: Number(count),
      items: rows.map((r) => ({
        id: r.id,
        feedback: r.feedback,
        question: r.question ?? '',
        answer: r.answer,
        username: r.username,
        created_at: r.created_at,
      })),
    };
  }
}

/** Everything under /admin needs the admin role. */
@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Admin)
export class AdminController {
  constructor(
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  stats() {
    return this.users.stats();
  }

  @Get('analytics')
  analytics(@Query() query: AnalyticsDto) {
    return this.users.analytics(query.days);
  }

  @Get('feedback')
  feedback(@Query() query: FeedbackPageDto) {
    return this.users.feedbackList(query.limit, query.offset, query.feedback);
  }

  @Get('users')
  listUsers() {
    return this.users.list();
  }

  @Post('users')
  createUser(@CurrentUser() actor: AuthUser, @Body() body: CreateUserDto) {
    return this.users.createUser(actor, body);
  }

  @Patch('users/:id/role')
  setRole(@CurrentUser() actor: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: RoleDto) {
    return this.users.setRole(actor, id, body.role);
  }

  @Patch('users/:id/block')
  setBlocked(@CurrentUser() actor: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: BlockDto) {
    return this.users.setBlocked(actor, id, body.blocked);
  }

  @Delete('users/:id')
  deleteUser(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AdminDeleteUserDto,
  ) {
    return this.users.deleteUser(actor, id, body.username);
  }

  @Get('audit-logs')
  auditLogs(@Query() page: PageDto) {
    return this.audit.list(page.limit, page.offset);
  }
}

@Module({ controllers: [AdminController], providers: [UsersService] })
export class UsersModule {}
