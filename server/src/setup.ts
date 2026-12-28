import { ArgumentsHost, Catch, HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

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
  // behind the host's proxy the caller's address arrives in X-Forwarded-For
  if (process.env.NODE_ENV === 'production') (app as NestExpressApplication).set('trust proxy', 1);
  serveApiDocs(app);
  serveFrontend(app as NestExpressApplication);
}

/** Browsable API reference at /api/docs. */
function serveApiDocs(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Study Chat API')
    .setDescription('Sign in with POST /api/auth/login, then press Authorize and paste the token.')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}

/** In the deployed image the built React app sits next to dist/; locally Vite serves it. */
function serveFrontend(app: NestExpressApplication) {
  const root = join(__dirname, '../public');
  if (!existsSync(root)) return;
  app.useStaticAssets(root);
  // React Router paths such as /documents/3 all load the same page
  app.use((req: { method: string; path: string }, res: { sendFile(path: string): void }, next: () => void) => {
    if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/')) return next();
    res.sendFile(join(root, 'index.html'));
  });
}
