import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve, sep } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** Files in here have a hash of their content in their name, so they never change. */
const HASHED_FILES = 'assets';
const KEEP_A_YEAR = 'public, max-age=31536000, immutable';
/** Kept, but asked about each time, so a new version of the app reaches people. */
const ASK_FIRST = 'no-cache';

/**
 * Lets the backend hand out the built PWA too, so a hosted app is one server
 * on one address. Call it before the app starts to listen. In development the
 * PWA has its own server, and this is not used.
 */
export function serveWebApp(app: NestExpressApplication, folder: string): void {
  const root = resolve(folder);
  if (!existsSync(join(root, 'index.html'))) {
    throw new Error('WEB_APP_FOLDER does not hold a built PWA. Run `pnpm build` first.');
  }

  app.use((request: IncomingMessage, response: ServerResponse, next: () => void) => {
    // No other site may show our pages in a frame, and a file is only ever what we say it is.
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (isPage(request)) {
      // Every page of the PWA is this one file. Its router reads the address.
      request.url = '/index.html';
    }
    next();
  });
  app.useStaticAssets(root, {
    index: false,
    setHeaders: (response: ServerResponse, path: string) => {
      const isHashed = path.startsWith(join(root, HASHED_FILES) + sep);
      response.setHeader('Cache-Control', isHashed ? KEEP_A_YEAR : ASK_FIRST);
    },
  });
}

/** A page of the PWA, such as `/sign-in`. Not the API, and not a file such as `/favicon.svg`. */
function isPage({ method, url = '/' }: IncomingMessage): boolean {
  const path = url.split('?')[0] ?? '/';
  const isApi = path === '/api' || path.startsWith('/api/');
  const lastPart = path.slice(path.lastIndexOf('/') + 1);
  return (method === 'GET' || method === 'HEAD') && !isApi && !lastPart.includes('.');
}
