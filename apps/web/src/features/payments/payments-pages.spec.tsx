import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatMonth, nextMonths } from '../../lib/dates.ts';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  stubBackend,
} from '../../test/open-app.tsx';
import { pickDate } from '../../test/pick-date.ts';

const OWN = 'GET bills/own?page=1&pageSize=50';
const LOT_BILLS = 'GET lots/14/bills?page=1&pageSize=50';
const CUSTOM = 'GET lots/14/monthly-amounts';
const BALANCES = 'GET lot-balances?page=1&pageSize=10&search=';
const LATE = `${BALANCES}&owes=overdue`;
const TOTALS = 'GET lot-balances/totals';
const DECEMBER = {
  id: 4,
  kind: 'monthly_dues',
  month: '2026-12-01',
  description: null,
  amount: 150_000,
  paid: 0,
  dueOn: '2026-12-15',
  overdue: false,
};
const BILLS = {
  lot: { id: 14, name: 'Phase 2, Lot 14' },
  currency: 'PHP',
  balance: 330_000,
  credit: 0,
  refundRequested: false,
  total: 4,
  items: [
    DECEMBER,
    { ...DECEMBER, id: 3, month: '2026-11-01', dueOn: '2026-11-15', overdue: true },
    {
      ...DECEMBER,
      id: 2,
      kind: 'one_off',
      month: null,
      description: 'Road repair',
      amount: 50_000,
      paid: 20_000,
      dueOn: '2026-10-31',
      overdue: true,
    },
    { ...DECEMBER, id: 1, month: '2026-10-01', dueOn: '2026-10-15', paid: 150_000 },
  ],
};
const OWN_BILLS = {
  ...BILLS,
  toPay: {
    today: '2026-12-31',
    beingChecked: null,
    overdue: null,
    next: null,
    nextDues: null,
  },
};
const NONE = answer({ total: 0, items: [] });
const SETTINGS = {
  monthlyAmount: 150_000,
  currency: 'PHP',
  partialPaymentsAllowed: true,
  paymentDetails: 'Cash: admin office',
};
const NOTHING_DUE = { overdue: 0, overdueSince: null, nextDueOn: null };
const LOT_14 = {
  id: 14,
  name: 'Lot 14',
  currency: 'PHP',
  balance: 330_000,
  credit: 0,
  overdue: 300_000,
  overdueSince: '2026-11-15',
  nextDueOn: '2027-01-10',
};
const TWO_BALANCES = answer({
  total: 2,
  items: [
    LOT_14,
    { ...LOT_14, id: 15, name: 'Lot 15', balance: 0, credit: 50_000, ...NOTHING_DUE },
  ],
});
const ALL_LOTS = {
  currency: 'PHP',
  lots: 320,
  overdue: { amount: 300_000, lots: 1 },
  notDue: { amount: 80_000, lots: 2 },
};

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const button = (name: string) => screen.getByRole('button', { name });
const rowsOf = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);

/** What each lot gets, while a charge is typed. */
const preview = () =>
  screen.getByRole('heading', { name: 'What each lot gets' }).parentElement?.textContent;

function openDues(path = '/dues') {
  const backend = stubBackend({
    'GET auth/me': signedInAsAdmin,
    'GET dues-settings': answer(SETTINGS),
    [BALANCES]: TWO_BALANCES,
    [TOTALS]: answer(ALL_LOTS),
    [LATE]: answer({ total: 11, items: [LOT_14] }),
    [LATE.replace('page=1', 'page=2')]: answer({
      total: 11,
      items: [{ ...LOT_14, id: 9, name: 'Lot 9', overdueSince: '2026-12-15' }],
    }),
    'PATCH dues-settings': answer({ ...SETTINGS, monthlyAmount: 180_000 }),
    'POST charges': answer({ lots: 2 }),
  });
  return { ...backend, ...openApp(path) };
}

function openLot(custom: object[] = []) {
  const backend = stubBackend({
    'GET auth/me': signedInAsAdmin,
    [LOT_BILLS]: answer(BILLS),
    [CUSTOM]: answer(custom),
    'GET lots/14/payments?page=1&pageSize=50': NONE,
    'GET lots/14/refunds?page=1&pageSize=50': NONE,
    'POST charges': answer({ lots: 1 }),
    'PUT lots/14/monthly-amounts': done,
    'DELETE lots/14/monthly-amounts': done,
  });
  return { ...backend, ...openApp('/dues/lots/14') };
}

describe('the bills page of a member', () => {
  it('shows the balance, the credit and how each bill is doing', async () => {
    stubBackend({ 'GET auth/me': signedIn, [OWN]: answer(OWN_BILLS) });

    openApp('/bills');

    expect(await screen.findByText('Phase 2, Lot 14')).toBeVisible();
    expect(await heading('Bills')).toBeVisible();
    expect(screen.getByText('Balance').parentElement).toHaveTextContent('Balance₱3,300.00');
    expect(screen.getByText('Credit').parentElement).toHaveTextContent('Credit₱0.00');
    expect(rowsOf('Bills')).toEqual([
      'December dues₱1,500.00due Dec 15, 2026Due',
      'November dues₱1,500.00due Nov 15, 2026Overdue',
      'Road repair₱500.00one-off · due Oct 31, 2026 · ₱200.00 paidOverdue',
      'October dues₱1,500.00due Oct 15, 2026Paid',
    ]);
  });

  it('says so when there are no bills yet', async () => {
    const none = { ...OWN_BILLS, balance: 0, total: 0, items: [] };
    stubBackend({ 'GET auth/me': signedIn, [OWN]: answer(none) });

    openApp('/bills');

    expect(await screen.findByText('No bills yet.')).toBeVisible();
  });

  it('has tabs to the account and back', async () => {
    stubBackend({ 'GET auth/me': signedIn, [OWN]: answer(OWN_BILLS) });
    const { user } = openApp('/bills');

    await user.click(await screen.findByRole('link', { name: 'Account' }));
    expect(await heading('Account')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Bills' }));
    expect(await heading('Bills')).toBeVisible();
  });

  it('is not there for a guard', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedInAsGuard });
    const { address } = openApp('/bills');

    expect(await heading('Which gate are you at?')).toBeVisible();
    expect(address()).toBe('/gate');
    expect(screen.queryByRole('link', { name: 'Bills' })).not.toBeInTheDocument();
    expect(Object.keys(sent)).not.toContain(OWN);
  });

  it('shows nothing of a lot to someone still waiting for approval', async () => {
    const { sent } = stubBackend({
      'GET auth/me': answer({ isProductOwner: false, membership: null, estate: null }),
    });
    const { address } = openApp('/bills');

    await waitFor(() => {
      expect(address()).toBe('/');
    });
    expect(Object.keys(sent)).not.toContain(OWN);
  });
});

describe('the dues page of an HOA Admin', () => {
  it('lists what each lot owes, with a way to its bills', async () => {
    openDues();

    expect(await screen.findByRole('link', { name: 'Bills of Lot 14' })).toHaveAttribute(
      'href',
      '/dues/lots/14',
    );
    expect(rowsOf('Balances')).toEqual([
      'Lot 14₱3,300.00Overdue since Nov 15',
      'Lot 15₱0.00Paid up, ₱500.00 credit',
    ]);
  });

  it('adds up what all lots owe', async () => {
    openDues();

    const overdue = await screen.findByRole('button', { name: /^Overdue/ });
    expect(overdue).toHaveTextContent('Overdue 1 lot ₱3,000.00');
    expect(button('Not due yet 2 lots ₱800.00')).toBeVisible();
    expect(screen.getByText('Still owed').parentElement).toHaveTextContent('₱3,800.00');
  });

  it('shows only the late lots, a page at a time, and every lot again', async () => {
    const { user, query } = openDues();

    await user.click(await screen.findByRole('button', { name: /^Overdue/ }));
    expect(await screen.findByText('Page 1 of 2')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Overdue lots, longest first' })).toBeVisible();
    expect(button('Overdue 1 lot ₱3,000.00')).toHaveAttribute('aria-pressed', 'true');
    // Only what is late, and not the whole balance.
    expect(rowsOf('Balances')).toEqual(['Lot 14₱3,000.00Overdue since Nov 15']);

    await user.click(button('Next'));
    expect(await screen.findByText('Overdue since Dec 15')).toBeVisible();
    // So that going back from a lot finds the same list.
    expect(query()).toBe('?owes=overdue&page=2');

    await user.click(button('Show all'));
    await waitFor(() => {
      expect(rowsOf('Balances')).toHaveLength(2);
    });
    expect(query()).toBe('');
  });

  it('never shows the other lots under the title of the late ones while those load', async () => {
    const { user, replies } = openDues();
    await screen.findByRole('link', { name: 'Bills of Lot 15' });
    replies[`${BALANCES}&owes=overdue`] = () => new Promise(() => undefined);

    await user.click(screen.getByRole('button', { name: /^Overdue/ }));
    expect(screen.getByRole('heading', { name: 'Overdue lots, longest first' })).toBeVisible();
    expect(screen.queryByRole('link', { name: /^Bills of/ })).not.toBeInTheDocument();
  });

  it('opens on the late lots from an address, and says what is due of a lot', async () => {
    const { replies } = openDues('/dues?owes=not_due');
    replies[`${BALANCES}&owes=not_due`] = answer({ total: 1, items: [LOT_14] });

    expect(await screen.findByRole('link', { name: 'Bills of Lot 14' })).toBeVisible();
    expect(rowsOf('Balances')).toEqual(['Lot 14₱300.00Due Jan 10']);
  });

  it('says that no lot owes anything', async () => {
    const { replies } = openDues();
    const none = { amount: 0, lots: 0 };
    replies[TOTALS] = answer({ ...ALL_LOTS, overdue: none, notDue: none });

    expect(await screen.findByText('No lot owes anything')).toBeVisible();
    expect(screen.getByText('320 lots, all paid up.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Overdue/ })).not.toBeInTheDocument();
  });

  it('still lists the lots when the totals did not load', async () => {
    const { replies } = openDues();
    replies[TOTALS] = refused(500, 'internal_error', 'Something went wrong.');

    expect(await screen.findByRole('link', { name: 'Bills of Lot 14' })).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
  });

  it('has a tab with its own address for each part', async () => {
    const { user } = openDues();

    await user.click(await screen.findByRole('link', { name: 'Monthly dues' }));
    expect(await screen.findByText('Each lot pays')).toBeVisible();
    expect(screen.queryByRole('list', { name: 'Balances' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Description')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Charge every lot' }));
    expect(screen.getByLabelText('Description')).toBeVisible();
    await user.click(screen.getByRole('link', { name: 'Balances' }));
    expect(await screen.findByRole('list', { name: 'Balances' })).toBeVisible();
  });

  it('shows the settings, and changes nothing before Save', async () => {
    const { user, sent } = openDues('/dues/monthly');
    const dues = within(await screen.findByRole('region', { name: 'Monthly dues' }));
    for (const text of ['₱1,500.00', 'Allowed', 'PHP', 'Cash: admin office']) {
      expect(dues.getByText(text)).toBeVisible();
    }

    await user.click(button('Change the monthly dues'));
    await user.type(screen.getByLabelText('Amount for each lot'), '9');
    await user.click(button('Cancel'));

    expect(screen.getByText('₱1,500.00')).toBeVisible();
    expect(sent['PATCH dues-settings']).toBeUndefined();
  });

  it('says that no bills are made while no amount is set', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      'GET dues-settings': answer({ ...SETTINGS, monthlyAmount: null, paymentDetails: null }),
    });
    openApp('/dues/monthly');

    expect(
      await screen.findByText('No monthly bills are made until you set an amount.'),
    ).toBeVisible();
    expect(screen.getAllByText('Not set yet')).toHaveLength(2);
  });

  it('sends only the settings that were changed', async () => {
    const { user, sent } = openDues('/dues/monthly');
    await user.click(await screen.findByRole('button', { name: 'Change the monthly dues' }));
    const amount = screen.getByLabelText('Amount for each lot');
    expect(amount).toHaveValue('1500.00');

    await user.clear(amount);
    await user.type(amount, '1800');
    await user.click(button('Save'));

    expect(await screen.findByText('₱1,800.00')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('The monthly dues are saved.');
    expect(screen.queryByLabelText('Amount for each lot')).not.toBeInTheDocument();
    expect(sent['PATCH dues-settings']).toEqual([{ monthlyAmount: '1800' }]);
  });

  it('turns partial payments off and changes where members pay', async () => {
    const { user, sent } = openDues('/dues/monthly');
    await user.click(await screen.findByRole('button', { name: 'Change the monthly dues' }));
    const details = screen.getByLabelText('Where members pay');

    await user.click(screen.getByLabelText('Not allowed'));
    await user.type(details, ', Mon to Sat');
    await user.click(button('Save'));

    await waitFor(() => {
      expect(sent['PATCH dues-settings']).toEqual([
        { partialPaymentsAllowed: false, paymentDetails: 'Cash: admin office, Mon to Sat' },
      ]);
    });
  });

  it('says what is wrong with an amount, beside it', async () => {
    const { user, replies } = openDues('/dues/monthly');
    replies['PATCH dues-settings'] = refused(400, 'invalid_input', 'Check the form.', [
      { field: 'monthlyAmount', message: 'Enter an amount above 0.' },
    ]);
    await user.click(await screen.findByRole('button', { name: 'Change the monthly dues' }));
    const amount = screen.getByLabelText('Amount for each lot');

    await user.clear(amount);
    await user.type(amount, '0');
    await user.click(button('Save'));

    await waitFor(() => {
      expect(amount).toHaveAccessibleDescription(/Enter an amount above 0\./);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks before it charges every lot', async () => {
    const { user, sent } = openDues('/dues/charge');
    await user.type(await screen.findByLabelText('Description'), 'Road repair');
    await user.type(screen.getByLabelText('Amount'), '3000');
    await pickDate(user, 'Due date', '2027-04-30');

    await user.click(button('Add charge'));
    const question = /^Charge every lot 3000 for Road repair, due Apr 30, 2027\?/;
    expect(screen.getByRole('group', { name: question })).toBeVisible();
    await user.click(button('Cancel'));
    expect(sent['POST charges']).toBeUndefined();

    await user.click(button('Add charge'));
    await user.click(button('Yes, charge'));

    expect(await screen.findByText(/on the bills of 2 lots/)).toBeVisible();
    expect(sent['POST charges']).toEqual([
      { lotId: null, description: 'Road repair', amount: '3000', dueOn: '2027-04-30' },
    ]);
    expect(screen.getByLabelText('Description')).toHaveValue('');
  });

  it('shows what each lot gets while it is typed', async () => {
    const { user } = openDues('/dues/charge');
    await user.type(await screen.findByLabelText('Description'), 'Road repair');
    await pickDate(user, 'Due date', '2027-04-30');
    await user.type(screen.getByLabelText('Amount'), '3000');
    expect(preview()).toBe('What each lot getsRoad repairDueApr 30, 2027To pay₱3,000.00');

    await user.type(screen.getByLabelText('Amount'), ' pesos');

    expect(preview()).toBe('What each lot getsRoad repairDueApr 30, 2027To pay–');
  });

  it('does not ask when a field is empty, and shows what is missing', async () => {
    const { user, replies } = openDues('/dues/charge');
    replies['POST charges'] = refused(400, 'invalid_input', 'Check the form.', [
      { field: 'description', message: 'Say what the charge is for.' },
    ]);
    await screen.findByLabelText('Description');

    await user.click(button('Add charge'));

    expect(await screen.findByText('Say what the charge is for.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Yes, charge' })).not.toBeInTheDocument();
  });
});

describe('the bills of one lot, for an HOA Admin', () => {
  it('shows the bills and charges only that lot', async () => {
    const { user, sent } = openLot();
    expect(await heading('Phase 2, Lot 14')).toBeVisible();
    expect(rowsOf('Bills')).toHaveLength(4);
    const loads = sent[LOT_BILLS]?.length ?? 0;

    await user.type(screen.getByLabelText('Description'), 'Penalty');
    await user.type(screen.getByLabelText('Amount'), '200');
    await pickDate(user, 'Due date', '2027-01-31');
    await user.click(button('Add charge'));
    await user.click(button('Yes, charge'));

    expect(await screen.findByText(/on the bills of Phase 2, Lot 14/)).toBeVisible();
    expect(sent['POST charges']).toEqual([
      { lotId: 14, description: 'Penalty', amount: '200', dueOn: '2027-01-31' },
    ]);
    expect(sent[LOT_BILLS]).toHaveLength(loads + 1);
  });

  it('sets a custom amount from a month to come', async () => {
    const { user, sent } = openLot();
    expect(await screen.findByText(/pays the same as the other lots/)).toBeVisible();
    const [, second = ''] = nextMonths(new Date(), 2);

    await user.type(screen.getByLabelText('Amount each month'), '1800');
    await user.selectOptions(screen.getByLabelText('Starting'), formatMonth(second));
    await user.click(button('Save'));

    expect(await screen.findByText(/Saved for Phase 2, Lot 14/)).toBeVisible();
    expect(sent['PUT lots/14/monthly-amounts']).toEqual([
      { monthlyAmount: '1800', startsOn: second.slice(0, 7) },
    ]);
  });

  it('removes the custom amount', async () => {
    const { user, sent, replies } = openLot([{ monthlyAmount: 200_000, startsOn: '2027-01-01' }]);
    expect(await screen.findByText('From January 2027')).toBeVisible();

    replies[CUSTOM] = answer([]);
    await user.click(button('Remove custom amount'));

    expect(await screen.findByText(/from its next bill/)).toBeVisible();
    expect(sent['DELETE lots/14/monthly-amounts']).toHaveLength(1);
    expect(screen.queryByText('From January 2027')).not.toBeInTheDocument();
  });

  it('says so when the lot is not in this HOA', async () => {
    const { replies } = stubBackend({ 'GET auth/me': signedInAsAdmin });
    replies['GET lots/99/bills?page=1&pageSize=50'] = refused(404, 'not_found', 'Not found.');

    openApp('/dues/lots/99');

    expect(await screen.findByRole('alert')).toHaveTextContent('It may have been removed');
  });
});

const press = async (user: ReturnType<typeof openLot>['user'], name: string) => {
  await user.click(await screen.findByRole('button', { name }));
};

describe('what an HOA Admin records for a lot', () => {
  const RECORD = 'POST lots/14/recorded-payments';
  const REFUND = 'POST lots/14/refunds';
  const REFUNDS = 'GET lots/14/refunds?page=1&pageSize=50';

  it('is a payment, such as cash', async () => {
    const { user, sent, replies } = openLot();
    replies[RECORD] = answer({ id: 9 });
    await user.type(await screen.findByLabelText('Amount received'), '1500');
    await pickDate(user, 'Date paid', '2026-12-11');
    await user.type(screen.getByLabelText('Reference number'), 'CASH');
    await user.type(screen.getByLabelText('Note'), 'Paid at the office');
    await press(user, 'Record as approved');

    expect(await screen.findByText(/Recorded for Phase 2, Lot 14/)).toBeVisible();
    expect(sent[RECORD]).toEqual([
      {
        amount: '1500',
        paidOn: '2026-12-11',
        method: 'cash',
        referenceNumber: 'CASH',
        note: 'Paid at the office',
        submissionKey: expect.any(String),
      },
    ]);
    expect(screen.getByLabelText('Amount received')).toHaveValue('');
  });

  it('is a refund, only when the lot has credit', async () => {
    const { user, sent, replies } = openLot();
    expect(await screen.findByRole('button', { name: 'Record as approved' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Record refund' })).toBeNull();

    replies[LOT_BILLS] = answer({ ...BILLS, balance: 0, credit: 50_000, refundRequested: true });
    replies[RECORD] = answer({ id: 9 });
    replies[REFUND] = answer({ id: 4 });
    // Any recorded payment loads the lot again.
    await press(user, 'Record as approved');

    const amount = await screen.findByLabelText('Amount sent back');
    expect(amount).toHaveAccessibleDescription('Send it first, outside the app. At most ₱500.00.');
    expect(screen.getByText(/asked for the credit back/)).toBeVisible();
    await user.type(amount, '500');
    await press(user, 'Record refund');
    await waitFor(() => {
      expect(sent[REFUND]).toEqual([expect.objectContaining({ amount: '500', method: 'gcash' })]);
    });
    // So a second tap does not send the same refund again.
    await waitFor(() => {
      expect(screen.getByLabelText('Amount sent back')).toHaveValue('');
    });
    expect(screen.getByText(/The refund to .+ is recorded\./)).toBeVisible();
  });

  it('can be undone, for a refund, with a reason', async () => {
    const { user, sent, replies } = openLot();
    const refund = {
      id: 3,
      amount: 50_000,
      currency: 'PHP',
      method: 'gcash',
      referenceNumber: 'GC-9',
      recordedAt: '2026-12-20T03:00:00.000Z',
      reversalReason: null,
    };
    replies[REFUNDS] = answer({ total: 1, items: [refund] });
    replies['POST refunds/3/reverse'] = done;
    await press(user, 'Reverse the refund of ₱500.00');
    await user.type(screen.getByLabelText('Reason'), 'It never arrived');
    const undone = { ...refund, reversalReason: 'It never arrived' };
    replies[REFUNDS] = answer({ total: 1, items: [undone] });
    await press(user, 'Reverse refund');

    expect(await screen.findByText('Reversed')).toBeVisible();
    expect(sent['POST refunds/3/reverse']).toEqual([{ reason: 'It never arrived' }]);
    expect(screen.getByText(/The refund is reversed\. The credit is back\./)).toBeVisible();
  });
});
