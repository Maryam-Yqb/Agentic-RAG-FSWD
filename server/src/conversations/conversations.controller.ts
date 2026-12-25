import { Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, UserId } from '../auth/jwt-auth.guard';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  list(@UserId() userId: number) {
    return this.conversations.list(userId);
  }

  @Post()
  @HttpCode(200)
  create(@UserId() userId: number) {
    return this.conversations.create(userId);
  }

  @Get(':id/messages')
  messages(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.messages(userId, id);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.remove(userId, id);
  }
}
