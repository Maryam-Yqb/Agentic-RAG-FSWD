import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

type Limit = { name: string; max: number; windowSeconds: number };

const KEY = 'rate-limit';

/** At most `max` calls per window, per signed-in user, or per address before sign-in. */
export const RateLimit = (name: string, max: number, windowSeconds: number) =>
  SetMetadata(KEY, { name, max, windowSeconds } satisfies Limit);

/**
 * Counts are held in memory, which suits the single server this app runs on.
 * Override a limit with RATE_LIMIT_<NAME>; 0 switches it off.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const limit = this.reflector.get<Limit | undefined>(KEY, context.getHandler());
    if (!limit) return true;
    const max = Number(process.env[`RATE_LIMIT_${limit.name.toUpperCase()}`] ?? limit.max);
    if (!max) return true;

    const request = context.switchToHttp().getRequest();
    const username = String(request.body?.username ?? '').toLowerCase().slice(0, 64);
    // keying login by username too means one person's mistakes don't lock out a whole lab
    const address = limit.name === 'login' ? `${request.ip}:${username}` : request.ip;
    const who = request.user ? `user:${request.user.id}` : address;
    const key = `${limit.name}:${who}`;
    const now = Date.now();

    let entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      // drop expired entries now and then, so the map cannot grow without bound
      if (this.hits.size > 10_000) {
        for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
      }
      entry = { count: 0, resetAt: now + limit.windowSeconds * 1000 };
      this.hits.set(key, entry);
    }
    if (++entry.count > max) {
      const seconds = Math.ceil((entry.resetAt - now) / 1000);
      context.switchToHttp().getResponse().setHeader('Retry-After', seconds);
      throw new HttpException(`Too many requests. Try again in ${seconds} seconds.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
