import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../common/rate-limit';
import { CreateFlashcardDto, GenerateFlashcardsDto, ListFlashcardsDto, ReviewDto, UpdateFlashcardDto } from './flashcard.dto';
import { FlashcardsService } from './flashcards.service';

@ApiTags('Flashcards')
@ApiBearerAuth()
@Controller('study/flashcards')
@UseGuards(JwtAuthGuard)
export class FlashcardsController {
  constructor(private readonly flashcards: FlashcardsService) {}

  @Get()
  list(@UserId() userId: number, @Query() query: ListFlashcardsDto) {
    return this.flashcards.list(userId, query.course_id);
  }

  @Post()
  create(@UserId() userId: number, @Body() body: CreateFlashcardDto) {
    return this.flashcards.create(userId, body.front, body.back);
  }

  @Post('generate')
  @UseGuards(RateLimitGuard)
  @RateLimit('flashcards', 10, 60)
  generate(@UserId() userId: number, @Body() body: GenerateFlashcardsDto) {
    return this.flashcards.generate(userId, body.document_id, body.count);
  }

  @Patch(':id')
  update(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateFlashcardDto) {
    return this.flashcards.update(userId, id, body.front, body.back);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.flashcards.remove(userId, id);
  }

  @Post(':id/review')
  review(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: ReviewDto) {
    return this.flashcards.review(userId, id, body.grade);
  }
}
