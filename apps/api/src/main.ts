import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { loadAppConfig } from './config/app-config.js';

const config = loadAppConfig();
const app = await NestFactory.create<NestExpressApplication>(AppModule);

// The PWA and the backend share one domain, so every backend route sits under /api.
app.setGlobalPrefix('api');
// Do not tell callers which server software this is.
app.disable('x-powered-by');

await app.listen(config.port);
