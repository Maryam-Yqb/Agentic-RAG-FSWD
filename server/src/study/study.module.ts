import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module';
import { FlashcardsController } from './flashcards.controller';
import { FlashcardsService } from './flashcards.service';
import { StudyController } from './study.controller';
import { StudyService } from './study.service';

@Module({
  imports: [ChatModule],
  controllers: [StudyController, FlashcardsController],
  providers: [StudyService, FlashcardsService],
})
export class StudyModule {}
