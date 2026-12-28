import { Controller, Get, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { ConversationsModule } from './conversations/conversations.module';
import { DocumentsModule } from './documents/documents.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from './audit/audit.module';
import { ClassroomsModule } from './classrooms/classrooms.module';
import { CoursesModule } from './courses/courses.module';
import { databaseOptions } from './database/options';
import { NotesModule } from './notes/notes.module';
import { PlannerModule } from './planner/planner.module';
import { StudyModule } from './study/study.module';
import { UsersModule } from './users/users';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { status: 'ok' };
  }
}

@Module({
  imports: [TypeOrmModule.forRootAsync({ useFactory: databaseOptions }), AuditModule, AuthModule, UsersModule, ConversationsModule, DocumentsModule, ChatModule, StudyModule, CoursesModule, PlannerModule, NotesModule, ClassroomsModule],
  controllers: [HealthController],
})
export class AppModule {}
