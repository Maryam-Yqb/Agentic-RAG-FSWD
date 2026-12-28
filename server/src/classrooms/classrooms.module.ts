import { Body, Controller, Delete, Get, Module, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, UserId } from '../auth/auth-user';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { RateLimit, RateLimitGuard } from '../common/rate-limit';
import { Role } from '../database/entities';
import { ClassroomDocumentsDto, CreateAssignmentDto, CreateClassroomDto, JoinClassroomDto, SubmitAssignmentDto } from './classroom.dto';
import { ClassroomsService } from './classrooms.service';

const TEACHERS = [Role.Teacher, Role.Admin];

@ApiTags('Classrooms')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
class ClassroomsController {
  constructor(private readonly classrooms: ClassroomsService) {}

  @Get('classrooms')
  list(@UserId() userId: number) {
    return this.classrooms.list(userId);
  }

  @Post('classrooms')
  @Roles(...TEACHERS)
  create(@CurrentUser() user: AuthUser, @Body() body: CreateClassroomDto) {
    return this.classrooms.create(user, body.name);
  }

  @Post('classrooms/join')
  @UseGuards(RateLimitGuard)
  @RateLimit('join', 10, 60)
  join(@UserId() userId: number, @Body() body: JoinClassroomDto) {
    return this.classrooms.join(userId, body.code);
  }

  @Get('classrooms/:id')
  details(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.classrooms.details(userId, id);
  }

  @Delete('classrooms/:id')
  @Roles(...TEACHERS)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.classrooms.remove(user, id);
  }

  @Delete('classrooms/:id/members/:userId')
  removeMember(
    @UserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) memberId: number,
  ) {
    return this.classrooms.removeMember(userId, id, memberId);
  }

  @Put('classrooms/:id/documents')
  @Roles(...TEACHERS)
  setDocuments(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: ClassroomDocumentsDto) {
    return this.classrooms.setDocuments(userId, id, body.document_ids);
  }

  @Post('classrooms/:id/assignments')
  @Roles(...TEACHERS)
  assign(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: CreateAssignmentDto) {
    return this.classrooms.assign(userId, id, body);
  }

  @Get('assignments/:id')
  assignment(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.classrooms.assignment(userId, id);
  }

  @Post('assignments/:id/submit')
  submit(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: SubmitAssignmentDto) {
    return this.classrooms.submit(userId, id, body.answers);
  }
}

@Module({ imports: [AuthModule], controllers: [ClassroomsController], providers: [ClassroomsService] })
export class ClassroomsModule {}
