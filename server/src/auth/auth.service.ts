import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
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

    if (!(await bcrypt.compare(dto.current_password, user.hashedPassword))) {
      throw new BadRequestException('Current password is incorrect');
    }

    user.hashedPassword = await bcrypt.hash(dto.new_password, 12);
    user.tokenVersion += 1;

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

    if (!(await bcrypt.compare(dto.password, user.hashedPassword))) {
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

  private async token(user: Pick<User, 'id' | 'username' | 'role' | 'tokenVersion'>) {
    return {
      access_token: await this.jwt.signAsync({ sub: user.id, ver: user.tokenVersion }),
      token_type: 'bearer',
      username: user.username,
      role: user.role,
    };
  }
}
