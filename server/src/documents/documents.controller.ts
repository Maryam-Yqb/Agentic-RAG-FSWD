import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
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
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, CurrentUser, UserId } from '../auth/auth-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ListDocumentsDto, RenameDocumentDto, UploadDocumentDto } from './document.dto';
import { DocumentsService } from './documents.service';

const MAX_FILE_BYTES = 20 * 1024 * 1024;

@ApiTags('Documents')
@ApiBearerAuth()
@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' }, filename: { type: 'string' }, shared: { type: 'boolean' } },
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 2 } }))
  upload(
    @CurrentUser() user: AuthUser,
    @Body() body: UploadDocumentDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Attach a file in the "file" field');
    // multer reads the name as latin1; browsers send UTF-8
    const filename = body.filename || Buffer.from(file.originalname, 'latin1').toString('utf8');
    return this.documents.upload(user, filename, file.buffer, { isShared: body.shared });
  }

  @Get()
  list(@UserId() userId: number, @Query() query: ListDocumentsDto) {
    return this.documents.list(userId, query);
  }

  @Get(':id')
  details(@UserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.documents.details(userId, id);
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
