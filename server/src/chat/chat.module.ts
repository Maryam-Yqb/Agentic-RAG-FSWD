import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module';
import { DocumentsModule } from '../documents/documents.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { RagService } from './rag.service';
import { RetrievalService } from './retrieval.service';

@Module({
  imports: [ConversationsModule, DocumentsModule],
  controllers: [ChatController],
  providers: [ChatService, RagService, RetrievalService, LlmService],
  exports: [LlmService],
})
export class ChatModule {}
