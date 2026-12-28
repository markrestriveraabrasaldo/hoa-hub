import { Controller, Get, type INestApplication, Logger, type LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LoggingModule } from '../logging/logging.module.js';
import { ForbiddenError, NotFoundError, UnauthenticatedError } from './app-errors.js';
import { ErrorsModule } from './errors.module.js';

const EMAIL = 'ana.reyes@hoa-hub.test';

@Controller('fails')
class FailingController {
  @Get('not-found')
  notFound(): never {
    throw new NotFoundError();
  }

  @Get('unauthenticated')
  unauthenticated(): never {
    throw new UnauthenticatedError();
  }

  @Get('forbidden')
  forbidden(): never {
    throw new ForbiddenError();
  }

  @Get('bug')
  bug(): never {
    throw new Error(`duplicate key (email)=(${EMAIL}) in INSERT INTO accounts`);
  }
}

class RecordingLogger implements LoggerService {
  readonly errors: string[] = [];

  log(): void {
    // Not needed by these tests.
  }

  warn(): void {
    // Not needed by these tests.
  }

  error(message: unknown): void {
    this.errors.push(String(message));
  }
}

describe('AppExceptionFilter', () => {
  let app: INestApplication;
  let baseUrl: string;
  const written = new RecordingLogger();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [LoggingModule, ErrorsModule],
      controllers: [FailingController],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.listen(0);
    baseUrl = await app.getUrl();
    Logger.overrideLogger(written);
  });

  afterAll(async () => {
    Logger.overrideLogger(false);
    await app.close();
  });

  async function get(path: string): Promise<{ status: number; body: unknown }> {
    const response = await fetch(`${baseUrl}/fails/${path}`);
    return { status: response.status, body: await response.json() };
  }

  it('turns each typed error into its status and a plain message', async () => {
    expect(await get('not-found')).toEqual({
      status: 404,
      body: { code: 'not_found', message: 'Not found.' },
    });
    expect(await get('unauthenticated')).toEqual({
      status: 401,
      body: { code: 'not_signed_in', message: 'Sign in to continue.' },
    });
    expect(await get('forbidden')).toEqual({
      status: 403,
      body: { code: 'not_allowed', message: 'You are not allowed to do that.' },
    });
  });

  it('hides the details of an unexpected error from the caller and logs them masked', async () => {
    const result = await get('bug');

    expect(result).toEqual({
      status: 500,
      body: { code: 'unexpected', message: 'Something went wrong. Please try again.' },
    });
    expect(written.errors).toHaveLength(1);
    expect(written.errors[0]).toContain('"event":"request_failed"');
    expect(written.errors[0]).toContain('duplicate key');
    expect(written.errors[0]).not.toContain(EMAIL);
  });
});
