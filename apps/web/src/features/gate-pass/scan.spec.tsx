import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answer, openApp, refused, signedInAsGuard, stubBackend } from '../../test/open-app.tsx';
import type { HoaMap } from '../map/hoa-map.tsx';
import type { CameraProblem } from './qr-camera.ts';

// The real map needs a graphics chip. The end-to-end tests open it.
const map = vi.hoisted((): { isBroken: boolean; props?: Parameters<typeof HoaMap>[0] } => ({
  isBroken: false,
}));
vi.mock('../map/hoa-map.tsx', () => ({
  HoaMap: (props: Parameters<typeof HoaMap>[0]) => {
    if (map.isBroken) {
      throw new Error('No graphics here.');
    }
    map.props = props;
    return <section aria-label={props.label} />;
  },
}));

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
const CHECK_IN = 'POST check-ins';
const CHECK_OUT = 'POST check-outs';
const REFUSE = 'POST refusals';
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
  answer({ result, gate: 'South Gate', otherGates, inside: null, pass: PASS });
const INSIDE = { gate: 'North Gate', at: '2026-12-11T06:14:00.000Z' };
const leaving = (more: object = {}) =>
  answer({
    result: 'already_used',
    gate: 'South Gate',
    otherGates: [],
    inside: INSIDE,
    pass: PASS,
    ...more,
  });

const CHECKED_IN = answer({
  result: 'valid',
  gate: 'South Gate',
  otherGates: [],
  inside: null,
  pass: PASS,
  checkedInAt: '2026-12-11T06:14:00.000Z',
});
const GATE = { name: 'South Gate', shape: { type: 'Point', coordinates: [120.735, 15.205] } };
const LOT = { name: 'Phase 6, Lot 14', shape: { type: 'Point', coordinates: [120.737, 15.205] } };
const LINE = { type: 'LineString', coordinates: [GATE.shape.coordinates, LOT.shape.coordinates] };
const way = (more: object = {}) =>
  answer({ map: { gate: GATE, lot: LOT, route: { kind: 'along_roads', line: LINE }, ...more } });
const refusal = (more: object = {}) =>
  answer({
    result: 'valid',
    gate: 'South Gate',
    otherGates: [],
    inside: null,
    pass: PASS,
    refusedAt: '2026-12-11T06:14:00.000Z',
    ...more,
  });
const NOT_FOUND = answer({
  result: 'not_found',
  gate: 'South Gate',
  otherGates: [],
  inside: null,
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
const expectStillIn = () => {
  expect(screen.getByText('Checked in 2:14 PM')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Phase 6, Lot 14' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Scan next' })).toBeVisible();
};
const button = (name: string) => screen.findByRole('button', { name });
/** Presses a person of the visit, and then the ID they showed. */
const pickId = async (user: ReturnType<typeof open>['user'], person: number, type: string) => {
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^Person ${String(person)}`) }),
  );
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: type }));
};

beforeEach(() => {
  camera.isOn = false;
  map.isBroken = false;
  delete map.props;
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
    // Who it is for, and how many come along.
    expect(screen.getByRole('heading', { name: 'Ana Cruz + 2' })).toBeVisible();
    // Another gate is for when nobody waits at this one.
    expect(screen.queryByRole('button', { name: 'Change gate' })).toBeNull();
    const rows = screen
      .getAllByRole('term')
      .map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent ?? ''}`);
    expect(rows).toEqual([
      'Going to: Phase 6, Lot 14, Maple Grove',
      'Purpose: Guest',
      'Time: Dec 11, 2–8 PM',
      'People: 3 people',
      'Plate: NAB5521',
      'Note: Birthday visit',
    ]);
    expect(sent[SCAN]).toEqual([{ code: 'made-up-token' }]);
    // The camera is off while the guard reads the answer.
    expect(camera.isOn).toBe(false);

    await user.click(await button('Scan next'));
    expect(screen.queryByText('Ana Cruz + 2')).toBeNull();
    expect(await button('Change gate')).toBeVisible();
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
    expect(screen.getByText('Ana Cruz + 2')).toBeVisible();
  });

  it('shows no visitor for a code of no pass', async () => {
    open(NOT_FOUND);
    await showCode();

    expect(await screen.findByText('Pass not found')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Pass' })).toBeNull();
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

    expect(await screen.findByRole('heading', { name: 'Which gate are you at?' })).toBeVisible();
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

  describe('and checking in', () => {
    type User = ReturnType<typeof open>['user'];
    const chooseIds = async (user: User, count: number) => {
      for (let person = 1; person <= count; person += 1) {
        await pickId(user, person, person === 1 ? 'Passport' : 'National ID');
      }
    };
    const tickName = (user: User) =>
      user.click(screen.getByLabelText('The name on the ID is Ana Cruz'));

    it('needs an ID type for each person and the name, and then lets the visitor in', async () => {
      const { user, sent, replies } = open(found('valid'));
      replies[CHECK_IN] = CHECKED_IN;
      await showCode();
      await chooseIds(user, 2);
      // The keyboard is back on the person after each answer.
      expect(await button('Person 2 National ID')).toHaveFocus();
      await tickName(user);
      const notYet = await button('Check in: 1 ID left');
      expect(notYet).toHaveAttribute('aria-disabled', 'true');
      await user.click(notYet);
      expect(sent[CHECK_IN]).toBeUndefined();
      // One for each person on the pass, and no more.
      expect(screen.getAllByRole('button', { name: /^Person/ })).toHaveLength(3);
      expect(screen.getByText(/Ask the resident to raise the number/)).toBeVisible();

      await chooseIds(user, 3);
      await tickName(user);
      expect(await button('Check in: match the name')).toBeVisible();
      await tickName(user);
      await user.click(await button('Check in'));

      expect(await screen.findByText('Checked in 2:14 PM')).toBeVisible();
      expect(screen.getByText('Ana Cruz · 3 people, every ID checked')).toBeVisible();
      expect(screen.getByRole('heading', { name: 'Phase 6, Lot 14' })).toBeVisible();
      expect(sent[CHECK_IN]).toEqual([
        {
          code: 'made-up-token',
          idTypes: ['passport', 'national_id', 'national_id'],
          requestKey: expect.any(String) as unknown,
        },
      ]);
      await user.click(await button('Scan next'));
      expect(await screen.findByLabelText('Camera')).toBeVisible();
      expect(screen.queryByText(/Checked in/)).toBeNull();
    });

    it('has no place for the number or a photo of an ID', async () => {
      open(found('valid'));
      await showCode();

      expect(await screen.findByRole('region', { name: 'ID check' })).toBeVisible();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.getByText(/never the number or a photo/)).toBeVisible();
    });

    it.each(['expired', 'already_used', 'wrong_gate', 'cancelled', 'not_yet_valid'])(
      'is not there for a pass that is %s',
      async (result) => {
        open(found(result));
        await showCode();

        await button('Scan next');
        expect(screen.queryByRole('button', { name: /Check in/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Person/ })).toBeNull();
      },
    );

    it('says that it was not saved, keeps the IDs, and tries again as the same check-in', async () => {
      const { user, sent, replies } = open(found('valid'));
      replies[CHECK_IN] = refused(500, 'unexpected', 'Something went wrong.');
      await showCode();
      await chooseIds(user, 3);
      await tickName(user);
      await user.click(await button('Check in'));
      expect(await screen.findByText(/^Not saved/)).toBeVisible();

      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
      await user.click(await button('Check in'));
      expect(await screen.findByText(/^Not saved/)).toBeVisible();
      expect(screen.queryByText(/Checked in/)).toBeNull();

      replies[CHECK_IN] = CHECKED_IN;
      await user.click(await button('Check in'));
      expect(await screen.findByText('Checked in 2:14 PM')).toBeVisible();
      const [first, second] = sent[CHECK_IN] ?? [];
      expect(second).toEqual(first);
    });

    it('says when the number of people changed, or another gate was first', async () => {
      const { user, replies } = open(found('valid'));
      replies[CHECK_IN] = refused(409, 'id_checks_incomplete', 'This pass is for 4 people now.');
      await showCode();
      await chooseIds(user, 3);
      await tickName(user);
      await user.click(await button('Check in'));
      expect(await screen.findByText('This pass is for 4 people now.')).toBeVisible();

      replies[CHECK_IN] = answer({
        result: 'checked_in_elsewhere',
        gate: 'South Gate',
        otherGates: ['North Gate'],
        inside: null,
        pass: PASS,
        checkedInAt: null,
      });
      await user.click(await button('Check in'));
      expect(await screen.findByText('Already checked in')).toBeVisible();
      expect(screen.getByText('At North Gate.')).toBeVisible();
      expect(screen.queryByRole('button', { name: /^Person/ })).toBeNull();
    });
  });

  describe('and checking out', () => {
    const CHECKED_OUT = leaving({
      result: 'valid',
      inside: null,
      checkedOutAt: '2026-12-11T09:10:00.000Z',
    });

    it('checks out a visitor who is inside, and says when', async () => {
      const { user, sent, replies } = open(leaving());
      replies[CHECK_OUT] = CHECKED_OUT;
      await showCode();
      // Someone else with the same code still has to see that it is used.
      expect(await screen.findByText('Already used')).toBeVisible();
      expect(screen.getByText(/^Checked in at North Gate, Dec 11, 2:14 PM/)).toBeVisible();
      expect(screen.queryByRole('button', { name: /Check in/ })).toBeNull();
      await user.click(await button('Check out'));

      expect(await screen.findByText('Checked out 5:10 PM')).toBeVisible();
      expect(screen.getByText('Ana Cruz · Maple Grove, Phase 6, Lot 14')).toBeVisible();
      expect(sent[CHECK_OUT]).toEqual([
        { code: 'made-up-token', requestKey: expect.any(String) as unknown },
      ]);
      await user.click(await button('Scan next'));
      expect(await screen.findByLabelText('Camera')).toBeVisible();
    });

    it.each(['valid', 'already_used', 'expired'])(
      'is not there when nobody is inside: %s',
      async (result) => {
        open(found(result));
        await showCode();
        await button('Scan next');
        expect(screen.queryByRole('button', { name: 'Check out' })).toBeNull();
      },
    );

    it('is next to the ID check for someone who stayed the night', async () => {
      const { user, replies } = open(leaving({ result: 'valid' }));
      replies[CHECK_OUT] = CHECKED_OUT;
      await showCode();
      expect(await screen.findByRole('region', { name: 'ID check' })).toBeVisible();
      await user.click(await button('Check out'));
      expect(await screen.findByText('Checked out 5:10 PM')).toBeVisible();
    });

    it('says that it was not saved, and tries again as the same check-out', async () => {
      const { user, sent, replies } = open(leaving());
      replies[CHECK_OUT] = refused(500, 'unexpected', 'Something went wrong.');
      await showCode();
      await user.click(await button('Check out'));
      expect(await screen.findByText(/^Not saved/)).toBeVisible();

      replies[CHECK_OUT] = CHECKED_OUT;
      await user.click(await button('Check out'));
      expect(await screen.findByText('Checked out 5:10 PM')).toBeVisible();
      const [first, second] = sent[CHECK_OUT] ?? [];
      expect(second).toEqual(first);
    });

    it('says how the pass is when another guard was first', async () => {
      const { user, replies } = open(leaving());
      replies[CHECK_OUT] = leaving({ inside: null, checkedOutAt: null });
      await showCode();
      await user.click(await button('Check out'));
      await vi.waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Check out' })).toBeNull();
      });
      expect(screen.getByText('Already used')).toBeVisible();
    });
  });

  describe('and refusing entry', () => {
    it('asks for the reason, and says what happens next', async () => {
      const { user, sent, replies } = open(found('valid'));
      replies[REFUSE] = refusal();
      await showCode();
      await user.click(await button('Refuse entry'));

      expect(screen.getByText('Ana Cruz + 2')).toBeVisible();
      expect(screen.getAllByRole('radio')).toHaveLength(5);
      expect(screen.queryByRole('textbox')).toBeNull();
      await user.click(await button('Pick a reason first'));
      expect(sent[REFUSE]).toBeUndefined();

      await user.click(screen.getByLabelText('Name doesn’t match the ID'));
      await user.click(await button('Refuse entry'));
      expect(await screen.findByText('Entry refused')).toBeVisible();
      expect(screen.getByText('Ana Cruz · Name doesn’t match the ID')).toBeVisible();
      expect(screen.getByText(/gets an email with the reason/)).toBeVisible();
      expect(sent[REFUSE]).toEqual([
        {
          code: 'made-up-token',
          reason: 'name_mismatch',
          requestKey: expect.any(String) as unknown,
        },
      ]);
      expect(sent[CHECK_IN]).toBeUndefined();
      await user.click(await button('Scan next'));
      expect(await screen.findByLabelText('Camera')).toBeVisible();
    });

    it('asks what happened for another reason', async () => {
      const { user, sent, replies } = open(found('valid'));
      replies[REFUSE] = refused(400, 'invalid_input', 'Check the details and try again.', [
        { field: 'note', message: 'Say what the reason is.' },
      ]);
      await showCode();
      await user.click(await button('Refuse entry'));
      await user.click(screen.getByLabelText('Other'));
      await user.click(await button('Refuse entry'));
      expect(await screen.findByText('Say what the reason is.')).toBeVisible();

      replies[REFUSE] = refusal();
      await user.type(screen.getByLabelText('What happened?'), 'They brought a dog.');
      await user.click(await button('Refuse entry'));
      expect(await screen.findByText('Ana Cruz · Other')).toBeVisible();
      expect(sent[REFUSE]?.at(-1)).toMatchObject({ reason: 'other', note: 'They brought a dog.' });
    });

    it('goes back to the ID check, with the IDs that were picked', async () => {
      const { user } = open(found('valid'));
      await showCode();
      await pickId(user, 1, 'Passport');
      await user.click(await button('Refuse entry'));
      await user.click(await button('Go back'));

      expect(await button('Person 1 Passport')).toBeVisible();
      expect(await button('Check in: 2 IDs left')).toBeVisible();
    });

    it('says that it was not saved, and tries again as the same refusal', async () => {
      const { user, sent, replies } = open(found('valid'));
      replies[REFUSE] = refused(500, 'unexpected', 'Something went wrong.');
      await showCode();
      await user.click(await button('Refuse entry'));
      await user.click(screen.getByLabelText('No ID'));
      await user.click(await button('Refuse entry'));
      expect(await screen.findByText(/^Not saved/)).toBeVisible();

      replies[REFUSE] = refusal();
      await user.click(await button('Refuse entry'));
      expect(await screen.findByText('Entry refused')).toBeVisible();
      const [first, second] = sent[REFUSE] ?? [];
      expect(second).toEqual(first);
    });

    it('says so when the pass was cancelled in the meantime', async () => {
      const { user, replies } = open(found('valid'));
      replies[REFUSE] = refusal({ result: 'cancelled', refusedAt: null });
      await showCode();
      await user.click(await button('Refuse entry'));
      await user.click(screen.getByLabelText('No ID'));
      await user.click(await button('Refuse entry'));

      expect(await screen.findByText('Cancelled')).toBeVisible();
      expect(screen.queryByText('Entry refused')).toBeNull();
    });
  });

  describe('and showing the way once the visitor is in', () => {
    const KEY = '7a6f4e0e-0f0c-4c55-9d0a-5f1f3b0c8a11';
    const WAY = `GET check-ins/${KEY}/way`;
    /** Lets one visitor in, and then the map has this to show. */
    const letIn = async (reply: ReturnType<typeof answer>) => {
      vi.spyOn(crypto, 'randomUUID').mockReturnValue(KEY);
      const opened = open(
        answer({
          result: 'valid',
          gate: 'South Gate',
          otherGates: [],
          inside: null,
          pass: { ...PASS, people: 1 },
        }),
      );
      Object.assign(opened.replies, { [CHECK_IN]: CHECKED_IN, [WAY]: reply });
      const { user } = opened;
      await showCode();
      await pickId(user, 1, 'Passport');
      await user.click(screen.getByLabelText('The name on the ID is Ana Cruz'));
      await user.click(await button('Check in'));
      expect(await screen.findByText('Checked in 2:14 PM')).toBeVisible();
      return opened;
    };
    it('opens the map with the route from this gate, until the next scan', async () => {
      const { user } = await letIn(way());

      expect(await screen.findByRole('region', { name: 'Map of the way' })).toBeVisible();
      expect(screen.getByRole('heading', { name: 'How to get there' })).toBeVisible();
      expect(map.props?.shapes).toMatchObject({ lots: [LOT], places: [GATE], roads: [] });
      expect(map.props?.route).toMatchObject({ line: LINE, isAlongRoads: true });
      // The guard is at the gate already.
      expect(screen.queryByRole('link', { name: /^Directions/ })).toBeNull();
      expectStillIn();
      await user.click(await button('Scan next'));
      expect(screen.queryByRole('region', { name: 'Map of the way' })).toBeNull();
    });

    it('says so when this gate, or the lot, is not on the map', async () => {
      const { user, replies } = await letIn(
        way({ gate: null, route: { kind: 'no_gate', line: null } }),
      );
      expect(
        await screen.findByText('Route not available. The map shows where the lot is.'),
      ).toBeVisible();

      replies[WAY] = answer({ map: null });
      await user.click(await button('Scan next'));
      await showCode();
      await pickId(user, 1, 'Passport');
      await user.click(screen.getByLabelText('The name on the ID is Ana Cruz'));
      await user.click(await button('Check in'));
      expect(await screen.findByText('This lot is not on the map yet.')).toBeVisible();
      expectStillIn();
    });

    it('keeps the check-in and the lot when the map can’t load, and tries again', async () => {
      const { user, replies } = await letIn(refused(500, 'unexpected', 'Something broke.'));
      expect(await screen.findByText('Something broke.')).toBeVisible();
      expectStillIn();

      replies[WAY] = way();
      await user.click(await button('Try again'));
      expect(await screen.findByRole('region', { name: 'Map of the way' })).toBeVisible();
    });

    it('keeps them too on a phone that can’t draw a map', async () => {
      vi.spyOn(console, 'error').mockReturnValue();
      map.isBroken = true;
      await letIn(way());

      expect(await screen.findByText('The map can’t open on this phone.')).toBeVisible();
      expectStillIn();
    });
  });

  it('keeps nothing on the phone', async () => {
    open(found('valid'));
    await showCode();
    await screen.findByText('Valid');

    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });
});
