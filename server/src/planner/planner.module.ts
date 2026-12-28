import { Body, Controller, Delete, Get, Module, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserId } from '../auth/auth-user';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateExamDto, TimeZoneDto, UpdateTaskDto } from './planner.dto';
import { PlannerService } from './planner.service';
import { ProgressService } from './progress.service';

@ApiTags('Planner')
@ApiBearerAuth()
@Controller('planner')
@UseGuards(JwtAuthGuard)
class PlannerController {
  constructor(private readonly planner: PlannerService) {}

  @Get('exams')
  list(@UserId() userId: number) {
    return this.planner.list(userId);
  }

  @Post('exams')
  create(@UserId() userId: number, @Body() body: CreateExamDto) {
    return this.planner.create(userId, body);
  }

  @Get('exams/:id')
  details(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.planner.details(userId, id);
  }

  @Post('exams/:id/replan')
  replan(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: TimeZoneDto) {
    return this.planner.replan(userId, id, body.tz);
  }

  @Delete('exams/:id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.planner.remove(userId, id);
  }

  @Patch('tasks/:id')
  setDone(@UserId() userId: number, @Param('id', ParseIntPipe) id: number, @Body() body: UpdateTaskDto) {
    return this.planner.setDone(userId, id, body.done);
  }
}

@ApiTags('Progress')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard)
class ProgressController {
  constructor(private readonly service: ProgressService) {}

  @Get('progress')
  progress(@UserId() userId: number, @Query() query: TimeZoneDto) {
    return this.service.progress(userId, query.tz);
  }

  @Get('notifications')
  notifications(@UserId() userId: number, @Query() query: TimeZoneDto) {
    return this.service.notifications(userId, query.tz);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [PlannerController, ProgressController],
  providers: [PlannerService, ProgressService],
})
export class PlannerModule {}
