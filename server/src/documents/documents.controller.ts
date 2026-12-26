import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, CurrentUser, UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RenameDocumentDto } from './document.dto';
import { DocumentsService } from './documents.service';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach a file in the "file" field');
    // multer reads the name as latin1; browsers send UTF-8
    const filename = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return this.documents.upload(user, filename, file.buffer);
  }

  @Get()
  list(@UserId() userId: number) {
    return this.documents.list(userId);
  }

  @Patch(':id')
  rename(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number, @Body() body: RenameDocumentDto) {
    return this.documents.rename(user, id, body.filename);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.documents.remove(user, id);
  }
}
