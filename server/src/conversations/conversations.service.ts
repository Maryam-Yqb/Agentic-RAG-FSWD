import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import type { Citation } from '../chat/citations';
import { Conversation, Message } from '../database/entities';

const toConversation = (c: Conversation) => ({
  id: c.id,
  title: c.title,
  pinned: c.pinned,
  course_id: c.courseId,
  share_token: c.shareToken,
  created_at: c.createdAt,
});

const parseCitations = (raw: string | null): unknown => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const toMessage = (m: Message) => ({
  id: m.id,
  role: m.role,
  content: m.content,
  citations: m.citations,
  feedback: m.feedback ?? null,
  created_at: m.createdAt,
});

const toExportMessage = (m: Message) => ({
  ...toMessage(m),
  citations: parseCitations(m.citations),
});

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation) private readonly conversations: Repository<Conversation>,
    @InjectRepository(Message) private readonly messageRows: Repository<Message>,
  ) {}

  async list(userId: number) {
    const rows = await this.conversations.find({ where: { userId }, order: { pinned: 'DESC', id: 'DESC' } });
    return rows.map(toConversation);
  }

  async create(userId: number, title = 'New Chat', courseId?: number | null) {
    if (courseId) await this.assertOwnCourse(userId, courseId);
    const row = this.conversations.create({ userId, title, courseId: courseId ?? null });
    return toConversation(await this.conversations.save(row));
  }

  private async assertOwnCourse(userId: number, courseId: number) {
    const rows = await this.conversations.query('SELECT 1 FROM courses WHERE id = $1 AND user_id = $2', [
      courseId,
      userId,
    ]);
    if (!rows.length) throw new NotFoundException('Course not found');
  }

  /** Every per-conversation read or write goes through this ownership check. */
  async getOwned(userId: number, id: number) {
    const conversation = await this.conversations.findOneBy({ id });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (conversation.userId !== userId) throw new ForbiddenException('This conversation belongs to someone else');
    return conversation;
  }

  async update(userId: number, id: number, changes: { title?: string; pinned?: boolean; course_id?: number | null }) {
    const conversation = await this.getOwned(userId, id);
    if (changes.title !== undefined) conversation.title = changes.title;
    if (changes.pinned !== undefined) conversation.pinned = changes.pinned;
    if (changes.course_id !== undefined) {
      if (changes.course_id !== null) await this.assertOwnCourse(userId, changes.course_id);
      conversation.courseId = changes.course_id;
    }
    return toConversation(await this.conversations.save(conversation));
  }

  async messages(userId: number, id: number) {
    await this.getOwned(userId, id);
    const rows = await this.messageRows.find({ where: { conversationId: id }, order: { id: 'ASC' } });
    return rows.map(toMessage);
  }

  async remove(userId: number, id: number) {
    await this.getOwned(userId, id);
    await this.conversations.delete({ id });
    return { ok: true };
  }

  async removeAll(userId: number) {
    const result = await this.conversations.delete({ userId });
    return { ok: true, deleted: result.affected ?? 0 };
  }

  async exportAll(userId: number) {
    const convs = await this.conversations.find({ where: { userId }, order: { pinned: 'DESC', id: 'DESC' } });
    const ids = convs.map((c) => c.id);
    const messages = ids.length
      ? await this.messageRows.find({ where: { conversationId: In(ids) }, order: { id: 'ASC' } })
      : [];

    const byConversation = new Map<number, ReturnType<typeof toExportMessage>[]>();
    for (const m of messages) {
      const list = byConversation.get(m.conversationId) ?? [];
      list.push(toExportMessage(m));
      byConversation.set(m.conversationId, list);
    }

    return {
      exported_at: new Date().toISOString(),
      conversations: convs.map((c) => ({
        ...toConversation(c),
        messages: byConversation.get(c.id) ?? [],
      })),
    };
  }

  /** Gives the chat a link that any signed-in user can read. Sharing again keeps the same link. */
  async share(userId: number, id: number) {
    const conversation = await this.getOwned(userId, id);
    conversation.shareToken ??= randomBytes(18).toString('base64url');
    await this.conversations.save(conversation);
    return { share_token: conversation.shareToken };
  }

  async unshare(userId: number, id: number) {
    await this.getOwned(userId, id);
    await this.conversations.update({ id }, { shareToken: null });
    return { ok: true };
  }

  async shared(token: string) {
    const conversation = await this.conversations.findOneBy({ shareToken: token });
    if (!conversation) throw new NotFoundException('This link is not shared any more');
    const rows = await this.messageRows.find({ where: { conversationId: conversation.id }, order: { id: 'ASC' } });
    return {
      title: conversation.title,
      // file and page only: the quoted passages may come from private documents
      messages: rows.map((m) => ({
        role: m.role,
        content: m.content,
        sources: ((parseCitations(m.citations) as Citation[] | null) ?? []).map(({ index, source, page, unit }) => ({
          index,
          source,
          page,
          unit,
        })),
      })),
    };
  }

  async setFeedback(userId: number, conversationId: number, messageId: number, feedback: 'up' | 'down' | null) {
    await this.getOwned(userId, conversationId);
    const message = await this.messageRows.findOneBy({ id: messageId, conversationId });
    if (!message) throw new NotFoundException('Message not found');
    message.feedback = feedback;
    await this.messageRows.save(message);
    return { id: message.id, feedback: message.feedback };
  }
}
