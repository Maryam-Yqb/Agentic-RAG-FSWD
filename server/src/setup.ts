import { ArgumentsHost, Catch, HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/** The React client reads errors from `detail`, so keep that response shape. */
@Catch()
class DetailExceptionFilter extends BaseExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (!(exception instanceof HttpException)) return super.catch(exception, host);
    const body = exception.getResponse();
    const message = typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
    host
      .switchToHttp()
      .getResponse()
      .status(exception.getStatus())
      .json({ detail: Array.isArray(message) ? message.join(', ') : message });
  }
}

/** Shared by main.ts and the tests so both run the same app. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useGlobalFilters(new DetailExceptionFilter(app.getHttpAdapter()));
  app.enableCors({ origin: 'http://localhost:5173' });
}
