import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, openApp, refused, signedInAsGuard, stubBackend } from '../../test/open-app.tsx';
import type { CameraProblem } from './qr-camera.ts';

// No test browser has a camera. The end-to-end tests read a real code with one.
const camera = vi.hoisted(
  (): {
    isOn: boolean;
    read: (text: string) => void;
    fail: (problem: CameraProblem) => void;
  } => ({ isOn: false, read: () => null, fail: () => null }),
);
vi.mock('./qr-camera.ts', () => ({
  watchForQrCode: (
    _video: HTMLVideoElement,
    onCode: typeof camera.read,
    onProblem: typeof camera.fail,
  ) => {
    Object.assign(camera, { isOn: true, read: onCode, fail: onProblem });
    return () => {
      camera.isOn = false;
    };
  },
}));

const DUTY = 'GET gate-duty';
const SCAN = 'POST scans';
const LINK = 'https://hoa-hub.test/visit#token=made-up-token';
const PASS = {
  visitorName: 'Ana Cruz',
  type: 'guest',
  note: 'Birthday visit',
  people: 3,
  plateNumber: 'NAB5521',
  startsAt: '2026-12-11T06:00:00.000Z',
  endsAt: '2026-12-11T12:00:00.000Z',
  hoaName: 'Maple Grove',
  lotName: 'Phase 6, Lot 14',
  timeZone: 'Asia/Manila',
};
const found = (result: string, otherGates: string[] = []) =>
  answer({ result, gate: 'South Gate', otherGates, pass: PASS });

const NOT_FOUND = answer({
  result: 'not_found',
  gate: 'South Gate',
  otherGates: [],
  pass: null,
});

function open(reply: ReturnType<typeof answer>) {
  const backend = stubBackend({
    'GET auth/me': signedInAsGuard,
    [DUTY]: answer({
      gateId: 2,
      gates: [{ id: 2, name: 'South Gate', kind: 'village', areas: [] }],
    }),
    [SCAN]: reply,
  });
  return { ...backend, ...openApp('/gate') };
}
/** Holds a QR code in front of the camera. */
async function showCode(text = LINK): Promise<void> {
  await screen.findByLabelText('Camera');
  act(() => {
    camera.read(text);
  });
}
const button = (name: string) => screen.findByRole('button', { name });

beforeEach(() => {
  camera.isOn = false;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('checking a pass at the gate', () => {
  it('reads the token from the QR code, and shows what the guard needs', async () => {
    const { user, sent } = open(found('valid'));
    await showCode();

    expect(await screen.findByText('Valid')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'South Gate' })).toBeVisible();
    expect(screen.getByText('Until Dec 11, 8 PM')).toBeVisible();
    const rows = screen
      .getAllByRole('term')
      .map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent ?? ''}`);
    expect(rows).toEqual([
      'Visitor: Ana Cruz',
      'Purpose: Guest · Birthday visit',
      'People: 3',
      'Plate: NAB5521',
      'Going to: Maple Grove · Phase 6, Lot 14',
      'Time: Dec 11, 2–8 PM',
    ]);
    expect(sent[SCAN]).toEqual([{ code: 'made-up-token' }]);
    // The camera is off while the guard reads the answer.
    expect(camera.isOn).toBe(false);

    await user.click(await button('Scan next'));
    expect(screen.queryByText('Ana Cruz')).toBeNull();
    expect(camera.isOn).toBe(true);
  });

  it('takes the backup code when the QR code won’t scan', async () => {
    const { user, sent } = open(found('valid'));
    await user.type(await screen.findByLabelText('Backup code'), 'k7q2 m9xd');
    await user.click(await button('Check code'));

    expect(await screen.findByText('Valid')).toBeVisible();
    expect(sent[SCAN]).toEqual([{ code: 'k7q2 m9xd' }]);
  });

  it.each([
    ['not_yet_valid', [], 'Not yet valid', 'It starts Dec 11, 2 PM.'],
    ['expired', [], 'Expired', 'It ended Dec 11, 8 PM.'],
    ['cancelled', [], 'Cancelled', 'This pass can’t be used any more.'],
    ['not_approved', [], 'Not approved', 'An admin has not approved this pass.'],
    ['already_used', [], 'Already used', 'A visitor already came in with this pass.'],
    ['checked_in_elsewhere', ['North Gate'], 'Already checked in', 'At North Gate.'],
    ['wrong_gate', ['East Gate', 'North Gate'], 'Wrong gate', 'Use East Gate or North Gate.'],
    ['wrong_gate', [], 'Wrong gate', /^No gate lets visitors in for this lot yet/],
  ])('says why a pass is no good here: %s %j', async (result, gates, stamp, line) => {
    open(found(result, gates));
    await showCode();

    expect(await screen.findByText(stamp)).toBeVisible();
    expect(screen.getByText(line)).toBeVisible();
    expect(screen.getByText('Ana Cruz')).toBeVisible();
  });

  it('shows no visitor for a code of no pass', async () => {
    open(NOT_FOUND);
    await showCode();

    expect(await screen.findByText('Pass not found')).toBeVisible();
    expect(screen.queryByText('Visitor')).toBeNull();
  });

  it.each(['a menu', 'https://example.com/menu', 'https://example.com/#table=4'])(
    'does not send what a QR code of something else holds: %s',
    async (text) => {
      const { sent } = open(NOT_FOUND);
      await showCode(text);

      expect(await screen.findByText('Pass not found')).toBeVisible();
      // Only that it was one: it counts as a wrong code.
      expect(sent[SCAN]).toEqual([{ code: null }]);
    },
  );

  it('says to call the resident without a connection, and tries again', async () => {
    const { user, replies } = open(found('valid'));
    await screen.findByLabelText('Camera');
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await showCode();

    expect(await screen.findByRole('heading', { name: 'No connection' })).toBeVisible();
    expect(screen.getByText(/Call the resident to confirm the visitor/)).toBeVisible();
    expect(screen.queryByText('Valid')).toBeNull();

    replies[SCAN] = found('valid');
    await user.click(await button('Try again'));
    expect(await screen.findByText('Valid')).toBeVisible();
  });

  it('does not scan again by itself when something else went wrong', async () => {
    const { user, sent } = open(refused(500, 'internal_error', 'Something broke.'));
    await showCode();

    expect(await screen.findByText('Something broke.')).toBeVisible();
    expect(camera.isOn).toBe(false);
    expect(sent[SCAN]).toHaveLength(1);
    await user.click(await button('Scan next'));
    expect(camera.isOn).toBe(true);
  });

  it('says how long scanning is paused after too many wrong codes', async () => {
    const { user } = open(refused(429, 'scans_paused', 'You can scan again in 5 minutes.'));
    await showCode();

    expect(await screen.findByRole('heading', { name: 'Scanning is paused' })).toBeVisible();
    expect(screen.getByText('You can scan again in 5 minutes.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await user.click(await button('Scan next'));
    expect(camera.isOn).toBe(true);
  });

  it('asks for the gate again when an admin took the guard off it', async () => {
    const { replies } = open(refused(403, 'not_on_duty', 'Choose your gate first.'));
    await screen.findByLabelText('Camera');
    replies[DUTY] = answer({ gateId: null, gates: [] });
    await showCode();

    expect(await screen.findByRole('heading', { name: 'Choose your gate' })).toBeVisible();
  });

  it.each([
    ['blocked', /^The camera is blocked/],
    ['missing', /^The camera can’t be used/],
  ] as const)('still takes the backup code when the camera is %s', async (problem, text) => {
    open(found('valid'));
    await screen.findByLabelText('Camera');
    act(() => {
      camera.fail(problem);
    });

    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.getByLabelText('Backup code')).toBeVisible();
  });

  it('keeps nothing on the phone', async () => {
    open(found('valid'));
    await showCode();
    await screen.findByText('Valid');

    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });
});
