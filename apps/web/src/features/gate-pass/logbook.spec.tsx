import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  answer,
  openApp,
  refused,
  signedInAsAdmin,
  signedInAsGuard,
  signedInToEstate,
  stubBackend,
} from '../../test/open-app.tsx';
import { pickDate } from '../../test/pick-date.ts';

const ADD = 'POST logbook';
const lotsAt = (gateId: number, search = '') =>
  `GET logbook/lots?gateId=${String(gateId)}&pageSize=6&search=${search}`;
const LOT_14 = { id: 14, name: 'Phase 6, Lot 14', hoaName: 'Maple Grove' };
const asAdmin = {
  'GET auth/me': signedInAsAdmin,
  'GET gates?pageSize=100': answer({
    items: [
      { id: 1, name: 'North Gate' },
      { id: 2, name: 'South Gate' },
    ],
    total: 2,
  }),
  [lotsAt(1)]: answer({ items: [LOT_14], total: 1 }),
  [lotsAt(2)]: answer({ items: [LOT_14], total: 1 }),
};
const VISIT = {
  visitorName: 'Lito Garcia',
  gate: 'South Gate',
  lotName: 'Phase 6, Lot 14',
  hoaName: 'Maple Grove',
  cameInAt: '2026-12-10T01:30:00.000Z',
  leftAt: '2026-12-10T03:00:00.000Z',
  timeZone: 'Asia/Manila',
};
type User = ReturnType<typeof openApp>['user'];
const button = (name: string) => screen.findByRole('button', { name });

const keyOf = (body: unknown) => z.object({ requestKey: z.uuid() }).parse(body).requestKey;

async function fillIn(user: User): Promise<void> {
  await user.type(await screen.findByLabelText('Visitor’s name'), 'Lito Garcia');
  await user.selectOptions(screen.getByLabelText('Gate'), 'South Gate');
  await user.click(await screen.findByLabelText('Phase 6, Lot 14 · Maple Grove'));
  await pickDate(user, 'Came in', '2026-12-10T09:30');
}

describe('adding a visit from the paper logbook', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-11T05:35:00Z'), shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends what the guard wrote, and marks it as from the logbook', async () => {
    const { sent } = stubBackend({ ...asAdmin, [ADD]: answer(VISIT) });
    const { user } = openApp('/logbook');
    await fillIn(user);
    await pickDate(user, 'Went out', '2026-12-10T11:00');
    await user.click(await button('Add visit'));

    expect(await screen.findByText('From logbook')).toBeVisible();
    expect(screen.getByText('Dec 10, 9:30 AM')).toBeVisible();
    expect(screen.getByText('Dec 10, 11 AM')).toBeVisible();
    expect(sent[ADD]).toEqual([
      {
        gateId: 2,
        lotId: 14,
        visitorName: 'Lito Garcia',
        cameInAt: '2026-12-10T09:30',
        leftAt: '2026-12-10T11:00',
        requestKey: expect.any(String) as unknown,
      },
    ]);
    await user.click(await button('Add another visit'));
    expect(await screen.findByLabelText('Visitor’s name')).toHaveValue('');
  });

  it('says what is wrong, and keeps what was typed', async () => {
    stubBackend({
      ...asAdmin,
      [ADD]: refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'cameInAt', message: 'Visits can be added up to 7 days later.' },
      ]),
    });
    const { user } = openApp('/logbook');
    await fillIn(user);
    await user.click(await button('Add visit'));
    expect(await screen.findByText('Visits can be added up to 7 days later.')).toBeVisible();
    expect(screen.getByLabelText('Visitor’s name')).toHaveValue('Lito Garcia');
  });

  it('tries again as the same visit, and as another one after a correction', async () => {
    const { sent, replies } = stubBackend({
      ...asAdmin,
      [ADD]: refused(500, 'unexpected', 'Something went wrong.'),
    });
    const { user } = openApp('/logbook');
    await fillIn(user);
    await user.click(await button('Add visit'));
    expect(await screen.findByText('Something went wrong.')).toBeVisible();
    await user.click(await button('Add visit'));
    await user.type(screen.getByLabelText('Visitor’s name'), ' Jr');
    replies[ADD] = answer({ ...VISIT, leftAt: null });
    await user.click(await button('Add visit'));

    expect(await screen.findByText('Not written')).toBeVisible();
    const [first, second, third] = sent[ADD] ?? [];
    expect(second).toEqual(first);
    expect(third).toMatchObject({ visitorName: 'Lito Garcia Jr', leftAt: null });
    expect(keyOf(third)).not.toBe(keyOf(first));
  });

  it('says so when the guard did not write when they left', async () => {
    const { sent } = stubBackend({ ...asAdmin, [ADD]: answer({ ...VISIT, leftAt: null }) });
    const { user } = openApp('/logbook');
    await fillIn(user);
    await pickDate(user, 'Went out', '2026-12-10T11:00');
    await user.click(await button('Went out Thu, Dec 10 11:00 AM'));
    await user.click(await button('The guard did not write it'));
    expect(await button('Went out Not written')).toHaveFocus();
    await user.click(await button('Add visit'));

    await waitFor(() => {
      expect(sent[ADD]).toMatchObject([{ leftAt: null }]);
    });
  });

  it('has only the days that can still be added', async () => {
    stubBackend(asAdmin);
    const { user } = openApp('/logbook');
    await user.click(await button('Came in Pick a day and time'));

    expect(await button('Thursday, December 3, 2026')).toBeDisabled();
    expect(await button('Friday, December 4, 2026')).toBeEnabled();
    expect(await button('Friday, December 11, 2026')).toBeEnabled();
    expect(await button('Saturday, December 12, 2026')).toBeDisabled();
  });

  it('forgets the lot when another gate is picked', async () => {
    stubBackend(asAdmin);
    const { user } = openApp('/logbook');
    await fillIn(user);
    await user.selectOptions(screen.getByLabelText('Gate'), 'North Gate');
    expect(await screen.findByLabelText('Phase 6, Lot 14 · Maple Grove')).not.toBeChecked();
  });

  it('opens from the gate log of an estate too', async () => {
    stubBackend({ ...asAdmin, 'GET auth/me': signedInToEstate('estate_admin') });
    const { user } = openApp('/gate-log');
    await user.click(await screen.findByRole('link', { name: 'Add logbook visit' }));
    expect(await screen.findByRole('heading', { name: 'Add logbook visit' })).toBeVisible();
  });

  it('is not for a guard', async () => {
    stubBackend({
      'GET auth/me': signedInAsGuard,
      'GET gate-duty': answer({ gateId: null, gates: [] }),
    });
    openApp('/logbook');
    expect(await screen.findByRole('heading', { name: 'Choose your gate' })).toBeVisible();
  });
});
