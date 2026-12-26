import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Role } from '../database/entities';

export type AuthUser = { id: number; username: string; role: Role; createdAt: Date };

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthUser => context.switchToHttp().getRequest().user,
);

export const UserId = createParamDecorator(
  (_: unknown, context: ExecutionContext): number => context.switchToHttp().getRequest().user.id,
);
