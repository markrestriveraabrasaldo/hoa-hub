import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { AppConfig } from './config/app-config.js';
import { serveWebApp } from './web-app/serve-web-app.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);

// The PWA and the backend share one domain, so every backend route sits under /api.
app.setGlobalPrefix('api');
// Do not tell callers which server software this is.
app.disable('x-powered-by');
// Whose word to take for a visitor's network address, which limits sign-ups.
app.set('trust proxy', app.get(AppConfig).trustedProxies);
// Lets modules close what they opened, such as database connections, on stop.
app.enableShutdownHooks();

const { port, webAppFolder } = app.get(AppConfig);
if (webAppFolder !== undefined) {
  serveWebApp(app, webAppFolder);
}
await app.listen(port);
