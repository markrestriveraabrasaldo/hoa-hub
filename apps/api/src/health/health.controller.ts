import { Controller, Get } from '@nestjs/common';

export interface HealthResponse {
  readonly status: 'ok';
}

@Controller('health')
export class HealthController {
  /** Tells the PWA and the host that the backend is running. Holds no data. */
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
