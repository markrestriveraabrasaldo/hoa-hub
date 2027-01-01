import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { type Observable, tap } from 'rxjs';
import { PushDeliveryService } from './push-delivery.service.js';

/**
 * Looks for news to send to phones once a request that changed something is
 * done (Decision 2). News is saved in many places, each in its own
 * transaction. This is the one place that is after all of them, so no module
 * has to remember the phones, and none waits for them.
 */
@Injectable()
export class PushAfterInterceptor implements NestInterceptor {
  constructor(private readonly delivery: PushDeliveryService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { method } = context.switchToHttp().getRequest<IncomingMessage>();
    if (method === 'GET' || method === 'HEAD') {
      return next.handle();
    }
    return next.handle().pipe(
      tap({
        complete: () => {
          this.delivery.sendSoon();
        },
      }),
    );
  }
}
