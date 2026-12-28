import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { QueryFailedError, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Role, User } from '../database/entities';
import { AuthUser } from './auth-user';
import { ChangePasswordDto, CredentialsDto, DeleteAccountDto } from './credentials.dto';

const UNIQUE_VIOLATION = '23505';

const isUniqueViolation = (e: unknown) =>
  e instanceof QueryFailedError && (e.driverError as { code?: string }).code === UNIQUE_VIOLATION;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  /** New accounts are always ordinary users; only an admin can promote one. */
  async signup({ username, password }: CredentialsDto) {
    const existing = await this.users
      .createQueryBuilder('u')
      .where('LOWER(u.username) = LOWER(:username)', { username })
      .getOne();
    if (existing) throw new BadRequestException('Username already taken');

    try {
      const user = await this.users.save(
        this.users.create({ username, hashedPassword: await bcrypt.hash(password, 12) }),
      );
      return this.token(user);
    } catch (e) {
      if (isUniqueViolation(e)) throw new BadRequestException('Username already taken');
      throw e;
    }
  }

  async login({ username, password }: CredentialsDto) {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.hashedPassword')
      .where('LOWER(u.username) = LOWER(:username)', { username })
      .getOne();
    if (!user || !(await bcrypt.compare(password, user.hashedPassword))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    if (user.isBlocked) {
      throw new ForbiddenException('Your account has been blocked');
    }
    return this.token(user);
  }

  async changeUsername(actor: AuthUser, nextUsername: string) {
    try {
      return await this.users.manager.transaction(async (manager) => {
        const conflict = await manager
          .createQueryBuilder(User, 'u')
          .where('LOWER(u.username) = LOWER(:username) AND u.id != :id', { username: nextUsername, id: actor.id })
          .getOne();
        if (conflict) throw new BadRequestException('Username already taken');

        const user = await manager.findOneBy(User, { id: actor.id });
        if (!user) throw new UnauthorizedException('Could not validate credentials');

        const oldUsername = user.username;
        if (oldUsername !== nextUsername) {
          user.username = nextUsername;
          await manager.save(user);
          await this.audit.record(
            manager,
            { id: user.id, username: oldUsername },
            { action: 'update', entityType: 'user', entityId: user.id, details: `${oldUsername} -> ${nextUsername}` },
          );
        }
        return { username: nextUsername };
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new BadRequestException('Username already taken');
      throw e;
    }
  }

  async changePassword(actor: AuthUser, dto: ChangePasswordDto) {
    if (dto.new_password !== dto.confirm_password) {
      throw new BadRequestException('New password and confirmation do not match');
    }

    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.hashedPassword')
      .where('u.id = :id', { id: actor.id })
      .getOne();
    if (!user) throw new UnauthorizedException('Could not validate credentials');

    if (user.hasPassword && !(await bcrypt.compare(dto.current_password ?? '', user.hashedPassword))) {
      throw new BadRequestException('Current password is incorrect');
    }

    user.hashedPassword = await bcrypt.hash(dto.new_password, 12);
    user.tokenVersion += 1;
    user.hasPassword = true;

    await this.users.manager.transaction(async (manager) => {
      await manager.save(user);
      await this.audit.record(manager, actor, {
        action: 'update',
        entityType: 'user',
        entityId: user.id,
        details: 'password changed',
      });
    });

    return this.token(user);
  }

  async deleteAccount(actor: AuthUser, dto: DeleteAccountDto) {
    if (dto.confirmation !== 'DELETE') {
      throw new BadRequestException("Confirmation must equal 'DELETE'");
    }

    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.hashedPassword')
      .where('u.id = :id', { id: actor.id })
      .getOne();
    if (!user) throw new UnauthorizedException('Could not validate credentials');

    if (user.hasPassword && !(await bcrypt.compare(dto.password ?? '', user.hashedPassword))) {
      throw new BadRequestException('Password is incorrect');
    }

    await this.users.manager.transaction(async (manager) => {
      if (user.role === Role.Admin) {
        const [{ count }] = await manager.query<{ count: string }[]>(
          `SELECT COUNT(*)::text AS count FROM users WHERE role = $1 AND id != $2`,
          [Role.Admin, user.id],
        );
        if (Number(count) === 0) {
          throw new BadRequestException('Cannot delete the last admin account');
        }
      }

      await this.audit.record(
        manager,
        { id: user.id, username: user.username },
        { action: 'delete', entityType: 'user', entityId: user.id, details: user.username },
      );

      await manager.query('UPDATE documents SET user_id = NULL WHERE user_id = $1 AND is_shared = true', [user.id]);
      await manager.query('DELETE FROM documents WHERE user_id = $1 AND is_shared = false', [user.id]);
      await manager.query('DELETE FROM conversations WHERE user_id = $1', [user.id]);
      await manager.query('DELETE FROM users WHERE id = $1', [user.id]);
    });

    return { ok: true };
  }

  async getActivity(userId: number) {
    const manager = this.users.manager;
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setUTCDate(start.getUTCDate() - 6);

    const [docCountRows, chatCountRows, msgCountRows, docDailyRows, msgDailyRows, recentDocs, recentChats, recentLogs] =
      await Promise.all([
        manager.query<{ count: number }[]>('SELECT COUNT(*)::int AS count FROM documents WHERE user_id = $1', [userId]),
        manager.query<{ count: number }[]>('SELECT COUNT(*)::int AS count FROM conversations WHERE user_id = $1', [
          userId,
        ]),
        manager.query<{ count: number }[]>(
          `SELECT COUNT(*)::int AS count
           FROM messages m
           JOIN conversations c ON c.id = m.conversation_id
           WHERE c.user_id = $1 AND m.role = 'user'`,
          [userId],
        ),
        manager.query<{ day: string; count: number }[]>(
          `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
           FROM documents
           WHERE user_id = $1 AND created_at >= $2
           GROUP BY day`,
          [userId, start.toISOString()],
        ),
        manager.query<{ day: string; count: number }[]>(
          `SELECT TO_CHAR(m.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
           FROM messages m
           JOIN conversations c ON c.id = m.conversation_id
           WHERE c.user_id = $1 AND m.role = 'user' AND m.created_at >= $2
           GROUP BY day`,
          [userId, start.toISOString()],
        ),
        manager.query<{ id: number; filename: string; is_shared: boolean; created_at: Date }[]>(
          `SELECT id, filename, is_shared, created_at
           FROM documents
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT 5`,
          [userId],
        ),
        manager.query<{ id: number; title: string; created_at: Date }[]>(
          `SELECT id, title, created_at
           FROM conversations
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT 5`,
          [userId],
        ),
        manager.query<{ id: number; action: string; entity_type: string; details: string; created_at: Date }[]>(
          `SELECT id, action, entity_type, details, created_at
           FROM audit_logs
           WHERE actor_id = $1
           ORDER BY created_at DESC
           LIMIT 5`,
          [userId],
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

    const recent = [
      ...recentDocs.map((d) => ({
        id: `doc-${d.id}`,
        kind: 'document' as const,
        title: d.filename,
        detail: d.is_shared ? 'Uploaded shared document' : 'Uploaded document',
        created_at: d.created_at,
      })),
      ...recentChats.map((c) => ({
        id: `chat-${c.id}`,
        kind: 'chat' as const,
        title: c.title,
        detail: 'Started conversation',
        created_at: c.created_at,
      })),
      ...recentLogs.map((l) => ({
        id: `audit-${l.id}`,
        kind: 'audit' as const,
        title: `${l.action} ${l.entity_type}`,
        detail: l.details,
        created_at: l.created_at,
      })),
    ]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10);

    return {
      stats: {
        documents: docCountRows[0]?.count ?? 0,
        chats: chatCountRows[0]?.count ?? 0,
        messages: msgCountRows[0]?.count ?? 0,
      },
      daily,
      recent,
    };
  }

  async token(user: Pick<User, 'id' | 'username' | 'role' | 'tokenVersion'>) {
    return {
      access_token: await this.jwt.signAsync({ sub: user.id, ver: user.tokenVersion }),
      token_type: 'bearer',
      username: user.username,
      role: user.role,
    };
  }
}
