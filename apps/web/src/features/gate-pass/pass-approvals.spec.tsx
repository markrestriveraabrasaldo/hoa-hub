import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  stubBackend,
} from '../../test/open-app.tsx';

const WAITING = 'GET pass-approvals?page=1&pageSize=50';
const SETTINGS = 'PUT pass-settings';
const CREW = {
  id: 8,
  visitorName: 'BuildRight crew',
  type: 'construction',
  note: 'Kitchen renovation',
  people: 4,
  plateNumber: 'NAB5521',
  multiDay: true,
  startsAt: '2026-12-12T00:00:00.000Z',
  endsAt: '2026-12-16T09:00:00.000Z',
  status: 'waiting_approval',
  lot: { id: 14, name: 'Phase 2, Lot 14' },
  createdBy: 'Juan Cruz',
};
const NONE = answer({ total: 0, items: [], timeZone: 'Asia/Manila' });
const button = (name: string) => screen.findByRole('button', { name });

function open(replies: Parameters<typeof stubBackend>[0] = {}, page = '/gate-passes') {
  const backend = stubBackend({
    'GET auth/me': signedInAsAdmin,
    [WAITING]: answer({ total: 1, items: [CREW], timeZone: 'Asia/Manila' }),
    'GET pass-settings': answer({ needsApproval: ['construction'] }),
    'POST passes/8/approve': done,
    'POST passes/8/reject': done,
    [SETTINGS]: done,
    ...replies,
  });
  return { ...backend, ...openApp(page) };
}

describe('the passes that wait for an admin', () => {
  it('shows who comes, when and to which lot, and approves', async () => {
    const { user, sent, replies } = open();

    const list = within(await screen.findByRole('list', { name: 'Passes to approve' }));
    expect(list.getByRole('listitem')).toHaveTextContent(
      /BuildRight crew Construction · 4 people Phase 2, Lot 14/,
    );
    expect(screen.getByRole('link', { name: /^To approve/ })).toHaveTextContent('1');

    await user.click(await button('Open the pass of BuildRight crew'));
    const pass = within(screen.getByRole('region', { name: 'The pass of BuildRight crew' }));
    for (const fact of ['Juan Cruz', 'NAB5521', 'Kitchen renovation', 'Once a day']) {
      expect(pass.getByText(fact)).toBeVisible();
    }
    expect(pass.getByRole('region', { name: 'Gate pass' })).toHaveTextContent(/Dec 12.*Dec 16/);

    replies[WAITING] = NONE;
    await user.click(await button('Approve'));

    expect(await screen.findByText('No passes are waiting.')).toBeVisible();
    expect(sent['POST passes/8/approve']).toHaveLength(1);
    expect(screen.getByText(/The pass of BuildRight crew is approved\./)).toBeVisible();
  });

  it('asks why before it rejects', async () => {
    const { user, sent, replies } = open();
    await user.click(await button('Open the pass of BuildRight crew'));
    await user.click(await button('Reject'));
    expect(sent['POST passes/8/reject']).toBeUndefined();

    await user.type(screen.getByLabelText('Reason'), 'No work permit yet');
    replies[WAITING] = NONE;
    await user.click(await button('Reject pass'));

    expect(await screen.findByText('No passes are waiting.')).toBeVisible();
    expect(sent['POST passes/8/reject']).toEqual([{ reason: 'No work permit yet' }]);
    expect(screen.getByText(/The pass of BuildRight crew is rejected\./)).toBeVisible();
  });

  it('says so when it can’t be approved any more', async () => {
    const message = 'This pass no longer waits for approval. Nothing was changed.';
    const { user, replies } = open({
      'POST passes/8/approve': refused(409, 'pass_not_waiting', message),
    });
    await user.click(await button('Open the pass of BuildRight crew'));
    // Another admin was first, so it is not in the list any more.
    replies[WAITING] = NONE;
    await user.click(await button('Approve'));

    expect(await screen.findByText('No passes are waiting.')).toBeVisible();
    expect(screen.getByText(message, { exact: false })).toBeVisible();
  });

  it('is not for a member', async () => {
    const { address } = open({ 'GET auth/me': signedIn });

    await waitFor(() => {
      expect(address()).toBe('/bills');
    });
  });
});

describe('the types that need approval', () => {
  it('saves more of them, always with construction', async () => {
    const { user, sent } = open({}, '/gate-passes/rules');
    const always = await screen.findByRole('checkbox', { name: 'Construction (always on)' });
    expect(always).toBeChecked();
    expect(always).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: 'Service' }));
    await user.click(await button('Save'));

    expect(await screen.findByText(/Saved/)).toBeVisible();
    expect(sent[SETTINGS]).toEqual([{ needsApproval: ['construction', 'staff', 'service'] }]);
  });
});
