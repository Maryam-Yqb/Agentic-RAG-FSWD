import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentsService } from './documents/documents.service';
import { configureApp } from './setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  app.enableShutdownHooks();
  await app.get(DocumentsService).failInterruptedJobs();
  await app.listen(Number(process.env.PORT ?? 8000));
}

bootstrap();
