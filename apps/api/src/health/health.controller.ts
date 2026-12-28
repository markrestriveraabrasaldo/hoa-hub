import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/access.js';

export interface HealthResponse {
  readonly status: 'ok';
}

@Controller('health')
export class HealthController {
  /** Tells the PWA and the host that the backend is running. Holds no data. */
  @Public()
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
