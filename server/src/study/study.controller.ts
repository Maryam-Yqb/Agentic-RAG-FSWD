import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RateLimit, RateLimitGuard } from '../common/rate-limit';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateBookmarkDto, CreateQuizDto, SubmitQuizDto } from './study.dto';
import { StudyService } from './study.service';

@ApiTags('Study tools')
@ApiBearerAuth()
@Controller('study')
@UseGuards(JwtAuthGuard)
export class StudyController {
  constructor(private readonly study: StudyService) {}

  @Post('quizzes')
  @UseGuards(RateLimitGuard)
  @RateLimit('quiz', 10, 60)
  createQuiz(@UserId() userId: number, @Body() body: CreateQuizDto) {
    return this.study.createQuiz(userId, body.document_ids, body.count);
  }

  @Get('quizzes')
  listQuizzes(@UserId() userId: number) {
    return this.study.listQuizzes(userId);
  }

  @Get('quizzes/:id')
  getQuiz(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.study.getQuiz(userId, id);
  }

  @Post('quizzes/:id/submit')
  submitQuiz(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: SubmitQuizDto) {
    return this.study.submitQuiz(userId, id, body.answers);
  }

  @Post('documents/:id/summary')
  @UseGuards(RateLimitGuard)
  @RateLimit('summary', 10, 60)
  summarize(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.study.summarizeDocument(userId, id);
  }

  @Post('documents/:id/guide')
  @UseGuards(RateLimitGuard)
  @RateLimit('guide', 10, 60)
  studyGuide(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.study.studyGuide(userId, id);
  }

  @Post('documents/:id/mindmap')
  @UseGuards(RateLimitGuard)
  @RateLimit('mindmap', 10, 60)
  mindMap(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.study.mindMap(userId, id);
  }

  @Post('documents/:id/audio')
  @UseGuards(RateLimitGuard)
  @RateLimit('audio', 10, 60)
  audioOverview(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.study.audioOverview(userId, id);
  }

  @Post('bookmarks')
  createBookmark(@UserId() userId: number, @Body() body: CreateBookmarkDto) {
    return this.study.createBookmark(userId, body);
  }

  @Get('bookmarks')
  listBookmarks(@UserId() userId: number) {
    return this.study.listBookmarks(userId);
  }

  @Delete('bookmarks/:id')
  deleteBookmark(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.study.deleteBookmark(userId, id);
  }
}
