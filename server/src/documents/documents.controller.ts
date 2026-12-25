import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard, UserId } from '../auth/jwt-auth.guard';
import { DocumentsService } from './documents.service';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post()
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  upload(@UserId() userId: number, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach a file in the "file" field');
    // multer reads the name as latin1; browsers send UTF-8
    const filename = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return this.documents.upload(userId, filename, file.buffer);
  }

  @Get()
  list(@UserId() userId: number) {
    return this.documents.list(userId);
  }

  @Delete(':id')
  remove(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.documents.remove(userId, id);
  }
}
