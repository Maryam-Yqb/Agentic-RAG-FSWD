import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConversationsService } from '../conversations/conversations.service';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, MoreThan, Repository } from 'typeorm';
import { Message } from '../database/entities';
import { buildCitations, Citation } from './citations';
import { LlmService } from './llm.service';
import {
  directMessages,
  groundedMessages,
  NO_DOCUMENTS_ANSWER,
  NOT_FOUND_ANSWER,
  suggestionsPrompt,
  Turn,
} from './prompts';
import { RagService } from './rag.service';

type PreparedTurn = { conversationId: number; userMessageId: number; question: string; history: Turn[] };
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

  /** Finds or creates the conversation and saves (or edits) the user's message. */
  async start(
    userId: number,
    question: string,
    conversationId?: number | null,
    editMessageId?: number,
    courseId?: number | null,
  ): Promise<PreparedTurn> {
    const id = conversationId
      ? (await this.conversations.getOwned(userId, conversationId)).id
      : (await this.conversations.create(userId, question.slice(0, 40), courseId)).id;

    if (conversationId && editMessageId) {
      const target = await this.messages.findOneBy({ id: editMessageId, conversationId: id, role: 'user' });
      if (!target) throw new NotFoundException('Message not found');

      await this.messages.manager.transaction(async (manager) => {
        await manager.delete(Message, { conversationId: id, id: MoreThan(editMessageId) });
        await manager.update(Message, { id: editMessageId }, { content: question });
      });

      const recent = await this.messages.find({
        where: { conversationId: id, id: LessThan(editMessageId) },
        order: { id: 'DESC' },
        take: 6,
        select: { id: true, role: true, content: true },
      });
      return { conversationId: id, userMessageId: editMessageId, question, history: recent.reverse() };
    }

    const recent = await this.messages.find({
      where: { conversationId: id },
      order: { id: 'DESC' },
      take: 6,
      select: { id: true, role: true, content: true },
    });
    const savedUser = await this.messages.save(
      this.messages.create({ conversationId: id, role: 'user', content: question }),
    );
    return { conversationId: id, userMessageId: savedUser.id, question, history: recent.reverse() };
  }

  /** Streams the answer, saves it, and returns citations, saved messageId, and follow-up suggestions. */
  async answer(
    userId: number,
    turn: PreparedTurn,
    send: Send,
    signal: AbortSignal,
    documentIds?: number[],
    tutor = false,
  ): Promise<{ content: string; citations: Citation[]; messageId: number | null; suggestions: string[] }> {
    const { question, history, conversationId } = turn;
    const { route, passages } = await this.rag.run(
      userId,
      question,
      history,
      await this.scope(conversationId, documentIds),
      (step) => send('status', { step }),
    );
    if (signal.aborted) return { content: '', citations: [], messageId: null, suggestions: [] };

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
        ? groundedMessages(question, history, passages, tutor)
        : directMessages(question, history);
      for await (const token of this.llm.stream(messages, signal)) emit(token);
    }

    const built = route === 'grounded' ? buildCitations(passages, text) : { text, citations: [] };
    const finalText = built.text;
    const citations = built.citations;
    let messageId: number | null = null;
    try {
      const saved = await this.messages.save(
        this.messages.create({
          conversationId,
          role: 'assistant',
          content: finalText,
          citations: citations.length ? JSON.stringify(citations) : null,
        }),
      );
      messageId = saved.id;
    } catch (e) {
      // the answer is already on screen; a failed save must not break the stream
      this.logger.error(`Could not save the answer: ${e}`);
    }

    const suggestions =
      route === 'grounded' && citations.length > 0 && !signal.aborted
        ? await this.generateSuggestions(question, finalText)
        : [];

    return { content: finalText, citations, messageId, suggestions };
  }

  /**
   * The documents a question may search. An explicit selection wins; otherwise a
   * chat in a course is limited to that course. undefined means everything readable.
   */
  private async scope(conversationId: number, selected?: number[]): Promise<number[] | undefined> {
    if (selected?.length) return selected;
    const rows: { document_id: number | null }[] = await this.messages.query(
      `SELECT cd.document_id FROM conversations v
       LEFT JOIN course_documents cd ON cd.course_id = v.course_id
       WHERE v.id = $1 AND v.course_id IS NOT NULL`,
      [conversationId],
    );
    if (!rows.length) return undefined;
    const ids = rows.flatMap((r) => (r.document_id === null ? [] : [r.document_id]));
    // an empty course must not fall back to searching every document
    return ids.length ? ids : [-1];
  }

  private async generateSuggestions(question: string, answer: string): Promise<string[]> {
    try {
      const raw = await this.llm.complete(suggestionsPrompt(question, answer), { json: true });
      const parsed = JSON.parse(raw) as { suggestions?: unknown };
      if (!Array.isArray(parsed?.suggestions)) return [];
      return parsed.suggestions
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 3);
    } catch {
      return [];
    }
  }
}
