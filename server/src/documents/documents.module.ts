import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Document } from '../database/entities';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { EmbeddingService } from './embedding.service';
import { ExtractionService } from './extraction.service';
import { WebImportService } from './web-import.service';

@Module({
  imports: [TypeOrmModule.forFeature([Document])],
  controllers: [DocumentsController],
  providers: [DocumentsService, ExtractionService, EmbeddingService, WebImportService],
  exports: [EmbeddingService, TypeOrmModule],
})
export class DocumentsModule {}
