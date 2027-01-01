import { Injectable } from '@nestjs/common';
import { asc, eq, gt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { accounts, lots } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { nameUnlessErased } from '../auth/erased.js';
import { csvLine } from './csv.js';
import { billingBasics } from './dues-settings.service.js';
import { moneyByLot } from './ledger.js';
import type { Centavos } from './money.js';
import { payments, type PaymentMethod, type PaymentStatus, reversals } from './payments.schema.js';

/** How many payments are read at a time, so an HOA with years of them is no trouble. */
const BATCH = 1000;
/** Tells a spreadsheet that the text is UTF-8, so a name like Peña stays whole. */
const UTF8_MARK = '\uFEFF';

const METHOD_NAMES: Readonly<Record<PaymentMethod, string>> = {
  gcash: 'GCash',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
  other: 'Other',
};
const STATUS_NAMES: Readonly<Record<PaymentStatus, string>> = {
  pending: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

const reviewers = alias(accounts, 'reviewers');

/** The CSV file with an HOA's payments and the balance of each lot (design Decision 14). */
@Injectable()
export class PaymentReportService {
  constructor(private readonly scope: HoaScope) {}

  make(caller: Caller): Promise<string> {
    return this.scope.runFor(caller, async (data) => {
      const { currency } = await billingBasics(data);
      return [
        UTF8_MARK,
        csvLine([
          'Date paid',
          'Lot',
          `Amount sent in (${currency})`,
          `Amount received (${currency})`,
          'Method',
          'Reference number',
          'Status',
          'Reviewed by',
        ]),
        ...(await paymentLines(data)),
        csvLine([]),
        csvLine(['Lot', `Balance (${currency})`, `Credit (${currency})`]),
        ...(await balanceLines(data)),
      ].join('');
    });
  }
}

async function paymentLines(data: HoaData): Promise<string[]> {
  const lines: string[] = [];
  let after = 0;
  for (;;) {
    const rows = await data.tx
      .select({
        id: payments.id,
        paidOn: payments.paidOn,
        lot: lots.name,
        claimed: payments.amountClaimed,
        received: payments.amountReceived,
        method: payments.method,
        reference: payments.referenceNumber,
        status: payments.status,
        reversalId: reversals.id,
        reviewedByAccountId: payments.reviewedByAccountId,
        reviewer: nameUnlessErased(reviewers, payments.hoaId, payments.reviewedAt),
      })
      .from(payments)
      .innerJoin(lots, eq(lots.id, payments.lotId))
      .leftJoin(reversals, eq(reversals.paymentId, payments.id))
      .leftJoin(reviewers, eq(reviewers.id, payments.reviewedByAccountId))
      .where(data.owns(payments, gt(payments.id, after)))
      .orderBy(asc(payments.id))
      .limit(BATCH);
    lines.push(
      ...rows.map((row) =>
        csvLine([
          row.paidOn,
          row.lot,
          plain(row.claimed),
          row.received === null ? '' : plain(row.received),
          METHOD_NAMES[row.method],
          row.reference ?? '',
          row.reversalId === null ? STATUS_NAMES[row.status] : 'Reversed',
          row.reviewedByAccountId === null ? '' : (row.reviewer ?? 'Former resident'),
        ]),
      ),
    );
    const last = rows.at(-1);
    if (last === undefined || rows.length < BATCH) {
      return lines;
    }
    after = last.id;
  }
}

async function balanceLines(data: HoaData): Promise<string[]> {
  const money = moneyByLot(data);
  const rows = await data.tx
    .select({ name: lots.name, balance: money.balance, credit: money.credit })
    .from(lots)
    .innerJoin(money, eq(money.lotId, lots.id))
    .where(data.owns(lots))
    .orderBy(sql`${lots.name} COLLATE natural_order`, lots.id);
  return rows.map(({ name, balance, credit }) => csvLine([name, plain(balance), plain(credit)]));
}

/** `1500.00`, without a comma or a currency, so a spreadsheet can add it up. */
function plain(centavos: Centavos): string {
  const digits = String(centavos).padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
