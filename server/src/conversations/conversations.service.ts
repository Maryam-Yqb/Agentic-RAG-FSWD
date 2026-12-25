import { Injectable, NotFoundException } from '@nestjs/common';
import { Conversation, Message } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: number) {
    const rows = await this.prisma.conversation.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toConversation);
  }

  async create(userId: number, title = 'New Chat') {
    return toConversation(await this.prisma.conversation.create({ data: { userId, title } }));
  }

  /** Every per-conversation read or write goes through this ownership check. */
  async getOwned(userId: number, id: number) {
    const conversation = await this.prisma.conversation.findFirst({ where: { id, userId } });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  async messages(userId: number, id: number) {
    await this.getOwned(userId, id);
    const rows = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { id: 'asc' },
    });
    return rows.map(toMessage);
  }

  async remove(userId: number, id: number) {
    await this.getOwned(userId, id);
    await this.prisma.conversation.delete({ where: { id } });
    return { ok: true };
  }
}
