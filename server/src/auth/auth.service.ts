import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { CredentialsDto } from './credentials.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async signup({ username, password }: CredentialsDto) {
    try {
      const user = await this.prisma.user.create({
        data: { username, hashedPassword: await bcrypt.hash(password, 12) },
      });
      return this.token(user);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new BadRequestException('Username already taken');
      }
      throw e;
    }
  }

  async login({ username, password }: CredentialsDto) {
    const user = await this.prisma.user.findUnique({ where: { username } });
    if (!user || !(await bcrypt.compare(password, user.hashedPassword))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.token(user);
  }

  private async token(user: User) {
    return {
      access_token: await this.jwt.signAsync({ sub: user.id }),
      token_type: 'bearer',
      username: user.username,
    };
  }
}
