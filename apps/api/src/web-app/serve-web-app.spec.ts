import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HealthModule } from '../health/health.module.js';
import { serveWebApp } from './serve-web-app.js';

const PAGE = '<!doctype html><title>HOA Hub</title>';

async function startApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [HealthModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.setGlobalPrefix('api');
  return app;
}

describe('serving the PWA from the backend', () => {
  let folder: string;
  let app: NestExpressApplication;
  let baseUrl: string;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'hoa-hub-web-'));
    await mkdir(join(folder, 'assets'));
    await writeFile(join(folder, 'index.html'), PAGE);
    await writeFile(join(folder, 'sw.js'), '// service worker');
    await writeFile(join(folder, 'assets', 'index-abc123.js'), '// app');
    app = await startApp();
    serveWebApp(app, folder);
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
    await rm(folder, { recursive: true });
  });

  it.each(['/', '/sign-in', '/map/lots/12?from=home'])('opens the PWA at %s', async (path) => {
    const response = await fetch(`${baseUrl}${path}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toBe(PAGE);
  });

  it('still answers the API, with its own not found', async () => {
    const health = await fetch(`${baseUrl}/api/health`);
    const unknown = await fetch(`${baseUrl}/api/nothing-here`);

    expect(await health.json()).toEqual({ status: 'ok' });
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get('content-type')).toContain('application/json');
  });

  it('lets browsers keep hashed files, and ask again about the others', async () => {
    const hashed = await fetch(`${baseUrl}/assets/index-abc123.js`);
    const worker = await fetch(`${baseUrl}/sw.js`);

    expect(hashed.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(worker.headers.get('cache-control')).toBe('no-cache');
  });

  it('says a missing file is missing, and never sends a page in its place', async () => {
    const response = await fetch(`${baseUrl}/assets/index-old.js`);

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('<!doctype html>');
  });

  it('gives out nothing from outside its folder', async () => {
    const response = await fetch(`${baseUrl}/..%2f..%2fetc%2fpasswd.txt`);

    expect(response.ok).toBe(false);
  });

  it('does not let another site show the app in a frame', async () => {
    const response = await fetch(`${baseUrl}/sign-in`);

    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('refuses to start with a folder that holds no built PWA', async () => {
    const other = await startApp();

    expect(() => {
      serveWebApp(other, join(folder, 'assets'));
    }).toThrow('WEB_APP_FOLDER');
  });
});
