import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() === 'bearer' && token) {
      const payload = await this.jwt.verifyAsync<{ sub: number }>(token).catch(() => null);
      if (payload && Number.isInteger(payload.sub)) {
        const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
        if (user) {
          request.userId = user.id;
          return true;
        }
      }
    }
    throw new UnauthorizedException('Could not validate credentials');
  }
}

export const UserId = createParamDecorator(
  (_: unknown, context: ExecutionContext): number => context.switchToHttp().getRequest().userId,
);
