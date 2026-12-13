import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { AppModule } from './app.module.js';

async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Cards can carry images, and imported decks can carry many of them.
  app.useBodyParser('json', { limit: '50mb' });
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(','),
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}

/**
 * On Vercel the app runs as a serverless function: Vercel calls this handler
 * for each request instead of the app listening on a port. The Nest app is
 * created on the first request and reused while the function stays warm.
 */
type RequestHandler = (req: IncomingMessage, res: ServerResponse) => void;
let server: Promise<RequestHandler> | undefined;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  server ??= createApp().then(async (app) => {
    await app.init();
    return app.getHttpAdapter().getInstance() as RequestHandler;
  });
  (await server)(req, res);
}

// Everywhere else (local dev, Render, Docker…) run a normal HTTP server.
if (!process.env.VERCEL) {
  const app = await createApp();
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`Flash card API running on http://localhost:${port}/api`);
}
