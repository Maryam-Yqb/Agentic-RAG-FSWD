import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { User } from '../database/entities';
import { AuthService } from './auth.service';
import { GoogleService } from './google.service';
import { MailService } from './mail.service';

type Purpose = 'verify' | 'reset';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Email verification, password reset and Google sign-in. Each stays off until configured. */
@Injectable()
export class AccountService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly google: GoogleService,
  ) {}

  options() {
    return { email: this.mail.enabled, google_client_id: this.google.clientId };
  }

  async me(id: number) {
    const user = await this.users.findOneByOrFail({ id });
    return {
      id,
      username: user.username,
      role: user.role,
      created_at: user.createdAt,
      email: user.email,
      email_verified: Boolean(user.emailVerifiedAt),
      has_password: user.hasPassword,
    };
  }

  async setEmail(userId: number, email: string, password?: string) {
    this.requireMail();
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.hashedPassword')
      .where('u.id = :userId', { userId })
      .getOneOrFail();
    // a borrowed session must not be able to point password resets elsewhere
    if (user.hasPassword && !(await bcrypt.compare(password ?? '', user.hashedPassword))) {
      throw new BadRequestException('Password is incorrect');
    }
    const address = email.toLowerCase();
    if (user.email !== address || !user.emailVerifiedAt) {
      await this.users.update(userId, { email: address, emailVerifiedAt: null });
      await this.sendLink(userId, address, 'verify', 'Confirm your email', '/verify-email', 24 * 60);
    }
    return this.me(userId);
  }

  async verifyEmail(token: string) {
    const row = await this.consume(token, 'verify');
    try {
      const result = await this.users.update({ id: row.user_id, email: row.email }, { emailVerifiedAt: new Date() });
      if (!result.affected) throw new BadRequestException('This link is no longer valid');
    } catch (e) {
      if (e instanceof QueryFailedError) throw new BadRequestException('That email is already used by another account');
      throw e;
    }
    return { ok: true };
  }

  /** Always answers the same way, so it cannot be used to find out who has an account. */
  async forgotPassword(email: string) {
    this.requireMail();
    const user = await this.verifiedByEmail(email.toLowerCase());
    if (user && !user.isBlocked) {
      // not awaited: a slower reply would give away that the address exists
      void this.sendLink(user.id, user.email!, 'reset', 'Reset your password', '/reset-password', 60).catch(() => {});
    }
    return { ok: true };
  }

  async resetPassword(token: string, password: string) {
    const row = await this.consume(token, 'reset');
    const user = await this.users.findOneBy({ id: row.user_id, email: row.email });
    if (!user) throw new BadRequestException('This link is no longer valid');
    await this.users.manager.transaction(async (manager) => {
      await manager.update(User, user.id, {
        hashedPassword: await bcrypt.hash(password, 12),
        hasPassword: true,
        tokenVersion: user.tokenVersion + 1,
      });
      await this.audit.record(manager, user, {
        action: 'update',
        entityType: 'user',
        entityId: user.id,
        details: 'password reset',
      });
    });
    return { ok: true, username: user.username };
  }

  async googleSignIn(credential: string) {
    if (!this.google.clientId) throw new NotFoundException('Google sign-in is not set up');
    const identity = await this.google.verify(credential);

    let user = await this.users.findOneBy({ googleId: identity.id });
    // link to an existing account only when that account proved it owns the same address
    if (!user && identity.email) {
      user = await this.verifiedByEmail(identity.email);
      if (user) await this.users.update(user.id, { googleId: identity.id });
    }
    user ??= await this.createFromGoogle(identity.id, identity.email);
    if (user.isBlocked) throw new ForbiddenException('Your account has been blocked');
    return this.auth.token(user);
  }

  private async createFromGoogle(googleId: string, email: string | null) {
    const base = (email?.split('@')[0] ?? 'student').replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 24).padEnd(3, '_');
    let username = base;
    while (
      await this.users.createQueryBuilder('u').where('LOWER(u.username) = LOWER(:username)', { username }).getExists()
    ) {
      username = `${base}_${randomBytes(3).toString('hex')}`;
    }
    return this.users.save(
      this.users.create({
        username,
        hashedPassword: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
        hasPassword: false,
        googleId,
        email,
        emailVerifiedAt: email ? new Date() : null,
      }),
    );
  }

  private verifiedByEmail(email: string) {
    return this.users.findOneBy({ email, emailVerifiedAt: Not(IsNull()) });
  }

  private requireMail() {
    if (!this.mail.enabled) throw new NotFoundException('Email is not set up on this server');
  }

  /** Only the hash is stored, and a new link replaces the previous one. */
  private async sendLink(userId: number, email: string, purpose: Purpose, subject: string, path: string, minutes: number) {
    const token = randomBytes(32).toString('base64url');
    await this.users.query('DELETE FROM auth_tokens WHERE user_id = $1 AND purpose = $2', [userId, purpose]);
    await this.users.query(
      `INSERT INTO auth_tokens (token_hash, user_id, purpose, email, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [hash(token), userId, purpose, email, minutes],
    );
    const link = `${process.env.APP_URL!.replace(/\/$/, '')}${path}?token=${token}`;
    await this.mail.send(email, subject, `${subject}:\n\n${link}\n\nIf you did not ask for this, ignore this email.`);
  }

  /** A link works once. */
  private async consume(token: string, purpose: Purpose) {
    const [rows] = await this.users.query<[{ user_id: number; email: string }[], number]>(
      `DELETE FROM auth_tokens WHERE token_hash = $1 AND purpose = $2 AND expires_at > now() RETURNING user_id, email`,
      [hash(token), purpose],
    );
    if (!rows.length) throw new BadRequestException('This link is invalid or has expired');
    return rows[0];
  }
}
