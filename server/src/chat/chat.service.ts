import { Injectable, Logger } from '@nestjs/common';
import { ConversationsService } from '../conversations/conversations.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from '../database/entities';
import { buildCitations, Citation } from './citations';
import { LlmService } from './llm.service';
import { directMessages, groundedMessages, NO_DOCUMENTS_ANSWER, NOT_FOUND_ANSWER, Turn } from './prompts';
import { RagService } from './rag.service';

type PreparedTurn = { conversationId: number; question: string; history: Turn[] };
type Send = (event: 'status' | 'token', data: object) => void;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    private readonly conversations: ConversationsService,
    private readonly rag: RagService,
    private readonly llm: LlmService,
  ) {}

  /** Finds or creates the conversation and saves the user's message. */
  async start(userId: number, question: string, conversationId?: number | null): Promise<PreparedTurn> {
    const id = conversationId
      ? (await this.conversations.getOwned(userId, conversationId)).id
      : (await this.conversations.create(userId, question.slice(0, 40))).id;

    const recent = await this.messages.find({
      where: { conversationId: id },
      order: { id: 'DESC' },
      take: 6,
      select: { id: true, role: true, content: true },
    });
    await this.messages.insert({ conversationId: id, role: 'user', content: question });
    return { conversationId: id, question, history: recent.reverse() };
  }

  /** Streams the answer, saves it, and returns its citations. */
  async answer(userId: number, turn: PreparedTurn, send: Send, signal: AbortSignal): Promise<Citation[]> {
    const { question, history, conversationId } = turn;
    send('status', { step: 'rewriting_query' });
    const { route, passages } = await this.rag.run(userId, question, history);
    if (signal.aborted) return [];

    let text = '';
    const emit = (token: string) => {
      text += token;
      send('token', { text: token });
    };

    if (route === 'not_found') emit(NOT_FOUND_ANSWER);
    else if (route === 'no_documents') emit(NO_DOCUMENTS_ANSWER);
    else {
      const grounded = route === 'grounded';
      send('status', { step: grounded ? 'generating_grounded' : 'generating' });
      const messages = grounded
        ? groundedMessages(question, history, passages)
        : directMessages(question, history);
      for await (const token of this.llm.stream(messages, signal)) emit(token);
    }

    const citations = route === 'grounded' ? buildCitations(passages, text) : [];
    try {
      await this.messages.insert({
        conversationId,
        role: 'assistant',
        content: text,
        citations: citations.length ? JSON.stringify(citations) : null,
      });
    } catch (e) {
      // the answer is already on screen; a failed save must not break the stream
      this.logger.error(`Could not save the answer: ${e}`);
    }
    return citations;
  }
}
