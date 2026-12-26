import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser, CurrentUser } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { Role, User } from '../database/entities';

export class RoleDto {
  @IsEnum(Role)
  role!: Role;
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

const toUser = (u: User) => ({ id: u.id, username: u.username, role: u.role, created_at: u.createdAt });

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly audit: AuditService,
  ) {}

  async list() {
    return (await this.users.find({ order: { id: 'ASC' } })).map(toUser);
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
}

/** Everything under /admin needs the admin role. */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Admin)
export class AdminController {
  constructor(
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  @Get('users')
  listUsers() {
    return this.users.list();
  }

  @Patch('users/:id/role')
  setRole(@CurrentUser() actor: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: RoleDto) {
    return this.users.setRole(actor, id, body.role);
  }

  @Get('audit-logs')
  auditLogs(@Query() page: PageDto) {
    return this.audit.list(page.limit, page.offset);
  }
}

@Module({ controllers: [AdminController], providers: [UsersService] })
export class UsersModule {}
