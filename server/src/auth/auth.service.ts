import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { QueryFailedError, Repository } from 'typeorm';
import { User } from '../database/entities';
import { CredentialsDto } from './credentials.dto';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
  ) {}

  /** New accounts are always ordinary users; only an admin can promote one. */
  async signup({ username, password }: CredentialsDto) {
    try {
      const user = await this.users.save(
        this.users.create({ username, hashedPassword: await bcrypt.hash(password, 12) }),
      );
      return this.token(user);
    } catch (e) {
      if (e instanceof QueryFailedError && (e.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new BadRequestException('Username already taken');
      }
      throw e;
    }
  }

  async login({ username, password }: CredentialsDto) {
    const user = await this.users.findOne({
      where: { username },
      select: { id: true, username: true, role: true, hashedPassword: true },
    });
    if (!user || !(await bcrypt.compare(password, user.hashedPassword))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.token(user);
  }

  private async token(user: Pick<User, 'id' | 'username' | 'role'>) {
    return {
      access_token: await this.jwt.signAsync({ sub: user.id }),
      token_type: 'bearer',
      username: user.username,
      role: user.role,
    };
  }
}
