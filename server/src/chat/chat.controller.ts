import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit';
import { Body, Controller, Logger, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatDto } from './chat.dto';
import { ChatService } from './chat.service';

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chat: ChatService) {}

  /** Server-sent events: "status", "token" and a final "done". */
  @Post('stream')
  @UseGuards(RateLimitGuard)
  @RateLimit('chat', 30, 60)
  async stream(@UserId() userId: number, @Body() body: ChatDto, @Res() res: Response) {
    // runs before any header is sent, so a bad conversation id is a normal 404
    const turn = await this.chat.start(userId, body.message, body.conversation_id, body.edit_message_id, body.course_id);

    const abort = new AbortController();
    res.on('close', () => abort.abort());
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    });
    const send = (event: string, data: object) => {
      if (!res.writableEnded && !abort.signal.aborted) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    let content: string | undefined;
    let citations: object[] = [];
    let messageId: number | null = null;
    let suggestions: string[] = [];
    try {
      const result = await this.chat.answer(userId, turn, send, abort.signal, body.document_ids, body.tutor);
      content = result.content;
      citations = result.citations;
      messageId = result.messageId;
      suggestions = result.suggestions;
    } catch (e) {
      if (!abort.signal.aborted) {
        // details stay in the server log
        this.logger.error(e instanceof Error ? e.stack : e);
        send('token', { text: '\n\n⚠️ Something went wrong while answering. Please try again.' });
      }
    }
    send('done', {
      conversation_id: turn.conversationId,
      user_message_id: turn.userMessageId,
      message_id: messageId,
      ...(content !== undefined && { content }),
      citations,
      suggestions,
    });
    res.end();
  }
}
