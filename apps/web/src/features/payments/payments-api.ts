import { z } from 'zod';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, readJson } from '../../lib/api-client.ts';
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
});
export type LotBills = z.infer<typeof lotBills>;

const lotBalance = z.object({
  id: z.number(),
  name: z.string(),
  currency: z.string(),
  balance: z.number(),
  credit: z.number(),
});

const duesSettings = z.object({
  monthlyAmount: z.number().nullable(),
  currency: z.string(),
  partialPaymentsAllowed: z.boolean(),
  paymentDetails: z.string().nullable(),
});
export type DuesSettings = z.infer<typeof duesSettings>;
export interface DuesSettingsChange {
  readonly monthlyAmount?: string;
  readonly currency?: string;
  readonly partialPaymentsAllowed?: boolean;
  readonly paymentDetails?: string;
}

const customAmounts = z.array(z.object({ monthlyAmount: z.number(), startsOn: z.string() }));
const chargedLots = z.object({ lots: z.number() });

export function fetchOwnBills(page: number, signal: AbortSignal) {
  return apiGet(listPath('bills/own', page), lotBills, signal);
}

export function fetchLotBills(lotId: string, page: number, signal: AbortSignal) {
  return apiGet(listPath(`lots/${encodeURIComponent(lotId)}/bills`, page), lotBills, signal);
}

export function fetchLotBalances(search: string, page: number, signal: AbortSignal) {
  return apiGet(listPath('lot-balances', page, { search }), pageOf(lotBalance), signal);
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
  version: z.number(),
});
export type Payment = z.infer<typeof payment>;

const newPayment = z.object({ id: z.number() });

export function fetchPaymentPage(signal: AbortSignal) {
  return apiGet('payment-page', paymentPage, signal);
}

export function fetchPayments(lotId: number, page: number, signal: AbortSignal) {
  return apiGet(listPath(`lots/${String(lotId)}/payments`, page), pageOf(payment), signal);
}

export function fetchPayment(id: string, signal: AbortSignal) {
  return apiGet(`payments/${encodeURIComponent(id)}`, payment, signal);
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
