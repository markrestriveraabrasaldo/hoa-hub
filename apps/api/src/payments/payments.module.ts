import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BillingJobService } from './billing-job.service.js';
import { BillsController } from './bills.controller.js';
import { BillsService } from './bills.service.js';
import { ChargesController } from './charges.controller.js';
import { ChargesService } from './charges.service.js';
import { DuesSettingsController } from './dues-settings.controller.js';
import { DuesSettingsService } from './dues-settings.service.js';
import { LotAmountsController } from './lot-amounts.controller.js';
import { LotAmountsService } from './lot-amounts.service.js';
import { LotDuesService } from './lot-dues.service.js';
import { PaymentMailerService } from './payment-mailer.service.js';
import { PaymentReportController } from './payment-report.controller.js';
import { PaymentReportService } from './payment-report.service.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';
import { ReceiptsService } from './receipts.service.js';
import { RecordsController } from './records.controller.js';
import { RecordsService } from './records.service.js';
import { RefundsService } from './refunds.service.js';
import { SupportPaymentsController } from './support-payments.controller.js';
import { SupportPaymentsService } from './support-payments.service.js';

/** The add-manual-payment module: dues, bills and payments. */
@Module({
  imports: [AuthModule],
  controllers: [
    DuesSettingsController,
    LotAmountsController,
    ChargesController,
    BillsController,
    PaymentsController,
    ReviewsController,
    RecordsController,
    SupportPaymentsController,
    PaymentReportController,
  ],
  providers: [
    DuesSettingsService,
    LotAmountsService,
    LotDuesService,
    ChargesService,
    BillsService,
    BillingJobService,
    PaymentsService,
    ReceiptsService,
    ReviewsService,
    RecordsService,
    RefundsService,
    SupportPaymentsService,
    PaymentMailerService,
    PaymentReportService,
  ],
  exports: [LotDuesService],
})
export class PaymentsModule {}
