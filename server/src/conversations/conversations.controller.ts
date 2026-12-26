import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RenameConversationDto } from './conversation.dto';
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
  create(@UserId() userId: number) {
    return this.conversations.create(userId);
  }

  @Get(':id/messages')
  messages(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.messages(userId, id);
  }

  @Patch(':id')
  rename(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: RenameConversationDto) {
    return this.conversations.rename(userId, id, body.title);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.remove(userId, id);
  }
}
