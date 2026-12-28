import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities';
import { AuthUser } from './auth-user';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() === 'bearer' && token) {
      const payload = await this.jwt.verifyAsync<{ sub: number; ver?: number }>(token).catch(() => null);
      if (payload && Number.isInteger(payload.sub) && Number.isInteger(payload.ver)) {
        // the role and tokenVersion are read from the database, so changes apply immediately
        const user = await this.users.findOneBy({ id: payload.sub });
        if (user && payload.ver === user.tokenVersion) {
          if (user.isBlocked) throw new ForbiddenException('Your account has been blocked');
          request.user = { id: user.id, username: user.username, role: user.role, createdAt: user.createdAt } satisfies AuthUser;
          return true;
        }
      }
    }
    throw new UnauthorizedException('Could not validate credentials');
  }
}
