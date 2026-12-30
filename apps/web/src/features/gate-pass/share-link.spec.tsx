import { screen } from '@testing-library/react';
import { decodeQR } from 'qr/decode.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answer, openApp, signedIn, signedInAsAdmin, stubBackend } from '../../test/open-app.tsx';

const LINK = `${window.location.origin}/visit#token=made-up-token`;
const PASS = {
  id: 7,
  visitorName: 'Ana Cruz',
  type: 'guest',
  note: null,
  people: 3,
  plateNumber: null,
  multiDay: false,
  startsAt: '2026-12-11T06:00:00.000Z',
  endsAt: '2026-12-11T12:00:00.000Z',
  status: 'active',
  visits: [],
  lotId: 14,
  hoaName: 'Greenfield Village',
  lotName: 'Phase 2, Lot 14',
  timeZone: 'Asia/Manila',
  createdAt: '2026-12-11T05:40:00.000Z',
  rejectionReason: null,
  createdBy: null,
  isApproved: false,
  changes: 'all',
  backupCode: 'K7Q2M9XD',
  linkToken: 'made-up-token',
};

function open(more: object = {}, address = '/passes/7') {
  stubBackend({
    'GET auth/me': address.startsWith('/gate-passes') ? signedInAsAdmin : signedIn,
    'GET passes/7': answer({ ...PASS, ...more }),
  });
  return openApp(address);
}

/** The share menu of a phone, which no test browser has. */
function stubMenu(share: (data: ShareData) => Promise<void>): void {
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
}

const pressShare = async ({ user }: ReturnType<typeof open>) =>
  user.click(await screen.findByRole('button', { name: 'Share link' }));

describe('sharing the link of a pass', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    vi.restoreAllMocks();
  });

  it('opens the menu of the phone, with the link', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(() => Promise.resolve());
    stubMenu(share);
    await pressShare(open());

    expect(share).toHaveBeenCalledExactlyOnceWith({
      text: 'Gate pass for Greenfield Village, Dec 11, 2–8 PM',
      url: LINK,
    });
    expect(screen.queryByText(/The link is copied/)).toBeNull();
  });

  it('says nothing when the person closes the menu', async () => {
    stubMenu(() => Promise.reject(new DOMException('Closed', 'AbortError')));
    await pressShare(open());

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/The link is copied/)).toBeNull();
  });

  it('copies the link where there is no such menu', async () => {
    const page = open({}, '/gate-passes/7');
    await pressShare(page);

    expect(await screen.findByText(/The link is copied/)).toBeVisible();
    expect(await navigator.clipboard.readText()).toBe(LINK);
  });

  it('says so when it can’t', async () => {
    stubMenu(() => Promise.reject(new DOMException('No', 'NotAllowedError')));
    await pressShare(open());

    expect(await screen.findByText(/The link could not be shared/)).toBeVisible();
  });

  it('previews what the visitor sees', async () => {
    open();

    expect(await screen.findByRole('link', { name: 'See what the visitor sees' })).toHaveAttribute(
      'href',
      LINK,
    );
  });

  it('is only for the person who made the pass', async () => {
    open({ backupCode: null, linkToken: null });

    expect(
      await screen.findByText('Only the person who made this pass can see its codes.'),
    ).toBeVisible();
    expect(screen.queryByRole('img', { name: 'QR code of this pass' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share link' })).toBeNull();
  });

  it('has a QR code that opens the same link', async () => {
    open();
    const code = await screen.findByRole('img', { name: 'QR code of this pass' });

    expect(readCode(code)).toBe(LINK);
  });
});

/** Reads the drawing as a camera would, with four dots for each square. */
function readCode(code: HTMLElement): string {
  const size = Number(code.getAttribute('viewBox')?.split(' ')[2]);
  const width = size * 4;
  const data = new Uint8Array(width * width * 4).fill(255);
  const squares =
    code
      .querySelector('path')
      ?.getAttribute('d')
      ?.matchAll(/M(\d+) (\d+)/g) ?? [];
  for (const [, x, y] of squares) {
    for (let dot = 0; dot < 16; dot += 1) {
      const column = Number(x) * 4 + (dot % 4);
      const row = Number(y) * 4 + Math.floor(dot / 4);
      data.fill(0, (row * width + column) * 4, (row * width + column) * 4 + 3);
    }
  }
  return decodeQR({ width, height: width, data });
}
