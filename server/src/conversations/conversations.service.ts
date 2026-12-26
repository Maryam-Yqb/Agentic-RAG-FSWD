import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation, Message } from '../database/entities';

const toConversation = (c: Conversation) => ({ id: c.id, title: c.title, created_at: c.createdAt });

const toMessage = (m: Message) => ({
  id: m.id,
  role: m.role,
  content: m.content,
  citations: m.citations,
  created_at: m.createdAt,
});

@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation) private readonly conversations: Repository<Conversation>,
    @InjectRepository(Message) private readonly messageRows: Repository<Message>,
  ) {}

  async list(userId: number) {
    const rows = await this.conversations.find({ where: { userId }, order: { id: 'DESC' } });
    return rows.map(toConversation);
  }

  async create(userId: number, title = 'New Chat') {
    return toConversation(await this.conversations.save(this.conversations.create({ userId, title })));
  }

  /** Every per-conversation read or write goes through this ownership check. */
  async getOwned(userId: number, id: number) {
    const conversation = await this.conversations.findOneBy({ id });
    if (!conversation) throw new NotFoundException('Conversation not found');
    if (conversation.userId !== userId) throw new ForbiddenException('This conversation belongs to someone else');
    return conversation;
  }

  async rename(userId: number, id: number, title: string) {
    const conversation = await this.getOwned(userId, id);
    conversation.title = title;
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
}
