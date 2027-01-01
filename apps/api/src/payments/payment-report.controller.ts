import { Controller, Get, Header } from '@nestjs/common';
import { Allow, CurrentCaller, Needs } from '../auth/access.js';
import type { Caller } from '../auth/caller.js';
import { PaymentReportService } from './payment-report.service.js';

/** The report an HOA Admin downloads. */
@Allow('hoa_admin')
@Needs('dues')
@Controller('payment-report')
export class PaymentReportController {
  constructor(private readonly report: PaymentReportService) {}

  @Get()
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="payments.csv"')
  @Header('Cache-Control', 'no-store')
  make(@CurrentCaller() caller: Caller): Promise<string> {
    return this.report.make(caller);
  }
}
