import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateConversationDto, MessageFeedbackDto, UpdateConversationDto } from './conversation.dto';
import { ConversationsService } from './conversations.service';

@ApiTags('Chats')
@ApiBearerAuth()
@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  list(@UserId() userId: number) {
    return this.conversations.list(userId);
  }

  @Get('shared/:token')
  shared(@Param('token') token: string) {
    return this.conversations.shared(token);
  }

  @Post(':id/share')
  share(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.share(userId, id);
  }

  @Delete(':id/share')
  unshare(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.unshare(userId, id);
  }

  @Get('export')
  exportAll(@UserId() userId: number) {
    return this.conversations.exportAll(userId);
  }

  @Post()
  create(@UserId() userId: number, @Body() body: CreateConversationDto) {
    return this.conversations.create(userId, undefined, body?.course_id);
  }

  @Delete()
  removeAll(@UserId() userId: number) {
    return this.conversations.removeAll(userId);
  }

  @Get(':id/messages')
  messages(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.messages(userId, id);
  }

  @Patch(':id')
  update(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateConversationDto) {
    if (body.title === undefined && body.pinned === undefined && body.course_id === undefined) {
      throw new BadRequestException('Provide title, pinned or course_id');
    }
    return this.conversations.update(userId, id, body);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversations.remove(userId, id);
  }

  @Patch(':id/messages/:messageId/feedback')
  setFeedback(
    @UserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Param('messageId', ParseIntPipe) messageId: number,
    @Body() body: MessageFeedbackDto,
  ) {
    return this.conversations.setFeedback(userId, id, messageId, body.feedback ?? null);
  }
}
