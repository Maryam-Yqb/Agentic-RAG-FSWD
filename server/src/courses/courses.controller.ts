import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser, UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CourseDocumentsDto, CreateCourseDto, UpdateCourseDto } from './course.dto';
import { CoursesService } from './courses.service';

@ApiTags('Courses')
@ApiBearerAuth()
@Controller('courses')
@UseGuards(JwtAuthGuard)
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get()
  list(@UserId() userId: number) {
    return this.courses.list(userId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateCourseDto) {
    return this.courses.create(user, body.name, body.color);
  }

  @Get(':id')
  details(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.courses.details(userId, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateCourseDto) {
    return this.courses.update(user, id, body);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.courses.remove(user, id);
  }

  @Put(':id/documents')
  setDocuments(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: CourseDocumentsDto) {
    return this.courses.setDocuments(userId, id, body.document_ids);
  }
}
