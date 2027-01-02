import { z } from 'zod';
import {
  apiDelete,
  apiGet,
  apiGetFile,
  apiPatch,
  apiPost,
  apiPut,
  readJson,
} from '../../lib/api-client.ts';
import { listPath, pageOf } from '../../lib/paging.ts';

// Every amount that comes from the backend is a whole number of centavos.
// Every amount sent to it is the text someone typed.

const bill = z.object({
  id: z.number(),
  kind: z.enum(['monthly_dues', 'one_off']),
  month: z.string().nullable(),
  description: z.string().nullable(),
  amount: z.number(),
  paid: z.number(),
  dueOn: z.string(),
  overdue: z.boolean(),
});
export type Bill = z.infer<typeof bill>;

const lotBills = pageOf(bill).extend({
  lot: z.object({ id: z.number(), name: z.string() }),
  currency: z.string(),
  balance: z.number(),
  credit: z.number(),
  /** A member asked for the credit back, and no refund is recorded yet. */
  refundRequested: z.boolean(),
});
export type LotBills = z.infer<typeof lotBills>;

const owed = z.object({
  amount: z.number(),
  bills: z.number(),
  /** These three are of the oldest bill. */
  dueOn: z.string(),
  month: z.string().nullable(),
  description: z.string().nullable(),
});
export type Owed = z.infer<typeof owed>;

const ownBills = lotBills.extend({
  toPay: z.object({
    today: z.string(),
    /** Payments that wait for an admin. The two below are what is left without them. */
    beingChecked: z.object({ amount: z.number(), sentOn: z.string() }).nullable(),
    overdue: owed.nullable(),
    next: owed.nullable(),
    nextDues: z.object({ month: z.string(), amount: z.number() }).nullable(),
  }),
});
export type OwnBills = z.infer<typeof ownBills>;

const lotBalance = z.object({
  id: z.number(),
  name: z.string(),
  currency: z.string(),
  balance: z.number(),
  credit: z.number(),
  /** The part of the balance that is late. */
  overdue: z.number(),
  /** When the oldest late bill was due. */
  overdueSince: z.string().nullable(),
  /** When the first bill that is not late is due. */
  nextDueOn: z.string().nullable(),
});
export type LotBalance = z.infer<typeof lotBalance>;

const together = z.object({ amount: z.number(), lots: z.number() });

/** What all lots owe together. A lot that owes both is in both. */
const lotTotals = z.object({
  currency: z.string(),
  lots: z.number(),
  overdue: together,
  notDue: together,
});
export type LotTotals = z.infer<typeof lotTotals>;

/** Which lots to show: those with something late, or with something they do not have to pay yet. */
export type Owes = 'overdue' | 'not_due';

const duesSettings = z.object({
  monthlyAmount: z.number().nullable(),
  currency: z.string(),
  partialPaymentsAllowed: z.boolean(),
  paymentDetails: z.string().nullable(),
});
export type DuesSettings = z.infer<typeof duesSettings>;
export const SETTINGS_KEY = ['dues-settings'];

export interface DuesSettingsChange {
  readonly monthlyAmount?: string;
  readonly currency?: string;
  readonly partialPaymentsAllowed?: boolean;
  readonly paymentDetails?: string;
}

const customAmounts = z.array(z.object({ monthlyAmount: z.number(), startsOn: z.string() }));
const chargedLots = z.object({ lots: z.number() });

export function fetchOwnBills(page: number, signal: AbortSignal) {
  return apiGet(listPath('bills/own', page), ownBills, signal);
}

export function fetchLotBills(lotId: string, page: number, signal: AbortSignal) {
  return apiGet(listPath(`lots/${encodeURIComponent(lotId)}/bills`, page), lotBills, signal);
}

export function fetchLotBalances(search: string, page: number, signal: AbortSignal) {
  return apiGet(listPath('lot-balances', page, { search }), pageOf(lotBalance), signal);
}

/** One short page of the lots, all of them or only those that owe. */
export function fetchBalancePage(
  {
    search,
    owes,
    page,
    pageSize,
  }: {
    readonly search: string;
    readonly owes: Owes | null;
    readonly page: number;
    readonly pageSize: number;
  },
  signal: AbortSignal,
) {
  return apiGet(
    listPath('lot-balances', page, {
      pageSize: String(pageSize),
      search,
      ...(owes === null ? {} : { owes }),
    }),
    pageOf(lotBalance),
    signal,
  );
}

export function fetchLotTotals(signal: AbortSignal) {
  return apiGet('lot-balances/totals', lotTotals, signal);
}

export function fetchDuesSettings(signal: AbortSignal) {
  return apiGet('dues-settings', duesSettings, signal);
}

export async function changeDuesSettings(change: DuesSettingsChange) {
  return duesSettings.parse(await readJson(await apiPatch('dues-settings', change)));
}

export interface NewCharge {
  /** `null` charges every lot of the HOA. */
  readonly lotId: number | null;
  readonly description: string;
  readonly amount: string;
  readonly dueOn: string;
}

export async function addCharge(charge: NewCharge) {
  return chargedLots.parse(await readJson(await apiPost('charges', charge)));
}

export function fetchCustomAmounts(lotId: number, signal: AbortSignal) {
  return apiGet(`lots/${String(lotId)}/monthly-amounts`, customAmounts, signal);
}

export async function setCustomAmount(input: {
  lotId: number;
  monthlyAmount: string;
  /** A month, such as `2027-01`. */
  startsOn: string;
}): Promise<void> {
  const { lotId, ...amount } = input;
  await apiPut(`lots/${String(lotId)}/monthly-amounts`, amount);
}

export async function removeCustomAmount(lotId: number): Promise<void> {
  await apiDelete(`lots/${String(lotId)}/monthly-amounts`);
}

const paymentPage = z.object({
  lot: z.object({ id: z.number(), name: z.string() }),
  hoaName: z.string(),
  currency: z.string(),
  balance: z.number(),
  credit: z.number(),
  partialPaymentsAllowed: z.boolean(),
  /** Nobody can submit a payment before an admin sets this. */
  paymentDetails: z.string().nullable(),
});
export type PaymentPage = z.infer<typeof paymentPage>;

const payment = z.object({
  id: z.number(),
  status: z.enum(['pending', 'approved', 'rejected', 'cancelled']),
  amountClaimed: z.number(),
  amountReceived: z.number().nullable(),
  currency: z.string(),
  paidOn: z.string(),
  method: z.enum(['gcash', 'bank_transfer', 'cash', 'other']),
  referenceNumber: z.string().nullable(),
  extraMoney: z.enum(['credit', 'refund']),
  hasReceipt: z.boolean(),
  rejectionReason: z.string().nullable(),
  /** Why an approved payment was undone. */
  reversalReason: z.string().nullable(),
  version: z.number(),
});
export type Payment = z.infer<typeof payment>;

/** A payment with everything that happened to it, for the members of its lot. */
const ownPayment = payment.extend({
  timeZone: z.string(),
  recordedByAdmin: z.boolean(),
  /** Empty when there is no receipt to open. */
  receiptType: z.enum(['photo', 'pdf']).nullable(),
  submittedAt: z.iso.datetime(),
  reviewedAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  reversedAt: z.iso.datetime().nullable(),
  usedFor: z.array(
    z.object({
      billId: z.number(),
      month: z.string().nullable(),
      description: z.string().nullable(),
      amount: z.number(),
      isPaid: z.boolean(),
      usedAt: z.iso.datetime(),
    }),
  ),
});
export type OwnPayment = z.infer<typeof ownPayment>;

const newPayment = z.object({ id: z.number() });

export function fetchPaymentPage(signal: AbortSignal) {
  return apiGet('payment-page', paymentPage, signal);
}

export function fetchPayments(lotId: number, page: number, signal: AbortSignal) {
  return apiGet(listPath(`lots/${String(lotId)}/payments`, page), pageOf(payment), signal);
}

export function fetchPayment(id: string, signal: AbortSignal) {
  return apiGet(`payments/${encodeURIComponent(id)}`, ownPayment, signal);
}

/** The form holds the fields by the names the backend knows, and maybe a file named `receipt`. */
export async function submitPayment(lotId: number, form: FormData) {
  return newPayment.parse(await readJson(await apiPost(`lots/${String(lotId)}/payments`, form)));
}

export async function editPayment(id: number, form: FormData): Promise<void> {
  await apiPatch(`payments/${String(id)}`, form);
}

export async function cancelPayment(id: number): Promise<void> {
  await apiPost(`payments/${String(id)}/cancel`);
}

const lot = z.object({ id: z.number(), name: z.string() });

const waitingPayment = payment
  .pick({ id: true, amountClaimed: true, currency: true, paidOn: true, method: true })
  .extend({ lot });

const paymentReview = payment.extend({
  lot,
  balance: z.number(),
  /** Empty when the person's details were erased. */
  submittedBy: z.string().nullable(),
  note: z.string().nullable(),
  receiptType: z.enum(['photo', 'pdf']).nullable(),
  /** Earlier payments whose receipt is the same or looks alike. */
  possiblyReused: z.array(
    z.object({ paymentId: z.number(), lot, paidOn: z.string(), identical: z.boolean() }),
  ),
});
export type PaymentReview = z.infer<typeof paymentReview>;

const link = z.object({ url: z.string() });

export function fetchWaitingPayments(page: number, signal: AbortSignal) {
  return apiGet(listPath('payment-reviews', page), pageOf(waitingPayment), signal);
}

export function fetchReview(id: string, signal: AbortSignal) {
  return apiGet(`payment-reviews/${encodeURIComponent(id)}`, paymentReview, signal);
}

/** Like the two below, it works for a minute, so ask for it right before opening the receipt. */
export async function fetchReceiptUrl(id: number): Promise<string> {
  return (await apiGet(`payment-reviews/${String(id)}/receipt`, link)).url;
}

/** For a member of the lot. */
export async function fetchOwnReceiptUrl(id: number): Promise<string> {
  return (await apiGet(`payments/${String(id)}/receipt`, link)).url;
}

export async function approvePayment(input: {
  id: number;
  version: number;
  amountReceived: string;
  referenceNumber: string;
  note: string;
}): Promise<void> {
  const { id, ...approval } = input;
  await apiPost(`payments/${String(id)}/approve`, approval);
}

export async function rejectPayment(input: {
  id: number;
  version: number;
  reason: string;
}): Promise<void> {
  const { id, ...rejection } = input;
  await apiPost(`payments/${String(id)}/reject`, rejection);
}

const refund = payment
  .pick({ id: true, currency: true, method: true, reversalReason: true })
  .extend({ amount: z.number(), referenceNumber: z.string(), recordedAt: z.iso.datetime() });
export type Refund = z.infer<typeof refund>;

const refundRequest = z.object({
  id: z.number(),
  lot,
  credit: z.number(),
  currency: z.string(),
});

export interface NewRecord {
  readonly lotId: number;
  readonly amount: string;
  readonly paidOn: string;
  readonly method: string;
  readonly referenceNumber: string;
  readonly note: string;
  /** The reversed payment this one takes the place of. */
  readonly replacesPaymentId?: number;
  readonly submissionKey: string;
}

export async function recordPayment({ lotId, ...record }: NewRecord) {
  return newPayment.parse(
    await readJson(await apiPost(`lots/${String(lotId)}/recorded-payments`, record)),
  );
}

export async function reversePayment(input: { id: number; reason: string }): Promise<void> {
  await apiPost(`payments/${String(input.id)}/reverse`, { reason: input.reason });
}

export async function reverseRefund(input: { id: number; reason: string }): Promise<void> {
  await apiPost(`refunds/${String(input.id)}/reverse`, { reason: input.reason });
}

export function fetchRefunds(lotId: number, page: number, signal: AbortSignal) {
  return apiGet(listPath(`lots/${String(lotId)}/refunds`, page), pageOf(refund), signal);
}

export function fetchRefundRequests(page: number, signal: AbortSignal) {
  return apiGet(listPath('refund-requests', page), pageOf(refundRequest), signal);
}

export async function askForCredit(lotId: number): Promise<void> {
  await apiPost(`lots/${String(lotId)}/refund-request`);
}

export async function recordRefund(input: {
  lotId: number;
  amount: string;
  method: string;
  referenceNumber: string;
  submissionKey: string;
}): Promise<void> {
  const { lotId, ...sent } = input;
  await apiPost(`lots/${String(lotId)}/refunds`, sent);
}

const supportPayment = payment.extend({ lot, submittedBy: z.string().nullable() });
export type SupportPayment = z.infer<typeof supportPayment>;

function supportPath(hoaId: string, rest = ''): string {
  return `hoas/${encodeURIComponent(hoaId)}/payments${rest}`;
}

/** For a Product Owner. Each load of this and of a receipt is written to the HOA's audit trail. */
export function fetchSupportPayments(hoaId: string, page: number) {
  return apiGet(listPath(supportPath(hoaId), page), pageOf(supportPayment));
}

export async function fetchSupportReceiptUrl(hoaId: string, id: number): Promise<string> {
  return (await apiGet(supportPath(hoaId, `/${String(id)}/receipt`), link)).url;
}

/** A CSV file with every payment of the HOA and the balance of each lot. */
export function fetchPaymentReport(): Promise<Blob> {
  return apiGetFile('payment-report');
}
