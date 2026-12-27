import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UpdateConversationDto } from './conversation.dto';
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
  update(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateConversationDto) {
    if (body.title === undefined && body.pinned === undefined) {
      throw new BadRequestException('Provide title or pinned');
    }
    return this.conversations.update(userId, id, body);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.remove(userId, id);
  }
}
