import { Body, Controller, Logger, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatDto } from './chat.dto';
import { ChatService } from './chat.service';

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(private readonly chat: ChatService) {}

  /** Server-sent events: "status", "token" and a final "done". */
  @Post('stream')
  async stream(@UserId() userId: number, @Body() body: ChatDto, @Res() res: Response) {
    // runs before any header is sent, so a bad conversation id is a normal 404
    const turn = await this.chat.start(userId, body.message, body.conversation_id);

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

    let citations: object[] = [];
    try {
      citations = await this.chat.answer(userId, turn, send, abort.signal);
    } catch (e) {
      if (!abort.signal.aborted) {
        // details stay in the server log
        this.logger.error(e instanceof Error ? e.stack : e);
        send('token', { text: '\n\n⚠️ Something went wrong while answering. Please try again.' });
      }
    }
    send('done', { conversation_id: turn.conversationId, citations });
    res.end();
  }
}
