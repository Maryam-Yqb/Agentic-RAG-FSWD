import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { EmbeddingService } from './embedding.service';
import { ExtractionService } from './extraction.service';

@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService, ExtractionService, EmbeddingService],
  exports: [EmbeddingService],
})
export class DocumentsModule {}
