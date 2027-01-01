import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  openApp,
  signedInAsAdmin,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';

const POSTS = 'GET hoas/1/announcements?page=1';
const WATER = {
  id: 4,
  title: 'No water on Saturday',
  text: 'The water company repairs the main line.',
  hasPhoto: true,
  isPinned: true,
  isImportant: true,
  postedOn: '2027-01-02',
  editedOn: null,
  endsOn: '2027-01-09',
  isNew: false,
  places: [],
  admin: {
    audience: 'residents',
    guardsSee: false,
    hasEnded: false,
    endDatePassed: false,
    endedOn: null,
    postedBy: 'Maria Lim',
    seenBy: { seen: 84, readers: 120 },
  },
};
const ENDED = {
  ...WATER,
  id: 3,
  title: 'Road repair',
  hasPhoto: false,
  isPinned: false,
  isImportant: false,
  endsOn: null,
  admin: { ...WATER.admin, audience: 'everyone', hasEnded: true, endedOn: '2026-12-30' },
};
const page = (items: readonly object[]) =>
  answer({ items, total: items.length, today: '2027-01-02' });

describe('the announcements in the support view', () => {
  it('Product Owner reads: shows the posts, also what has ended, loads once, and has nothing to change', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas/1': answer({ name: 'Greenfield Village' }),
      [POSTS]: page([WATER, ENDED]),
    });
    openApp('/hoas/1/support/announcements');

    const [water, road] = await screen.findAllByRole('article');
    expect(water).toHaveTextContent('No water on Saturday');
    expect(water).toHaveTextContent(/Pinned\s*Residents only\s*Important · emailed\s*Has a photo/);
    expect(water).toHaveTextContent('The water company repairs the main line.');
    expect(water).toHaveTextContent('84 of 120 have seen it');
    expect(water).toHaveTextContent('Maria Lim · shown until Jan 9, 2027');
    expect(road).toHaveTextContent(/Everyone\s*Ended/);
    expect(road).toHaveTextContent('Ended by an admin on Dec 30, 2026');

    expect(screen.getByText(/recorded in this HOA’s audit trail/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Announcements' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Product Owner tries to post: there is no way to here.
    const main = within(screen.getByRole('main'));
    expect(main.queryByRole('button')).not.toBeInTheDocument();
    expect(main.queryByRole('link', { name: /New announcement|Edit/ })).not.toBeInTheDocument();
    // Each look is recorded, so it loads once.
    expect(sent[POSTS]).toHaveLength(1);
  });

  it('says so when the HOA has no announcements', async () => {
    stubBackend({
      'GET auth/me': signedInAsProductOwner,
      'GET hoas/1': answer({ name: 'Greenfield Village' }),
      [POSTS]: page([]),
    });
    openApp('/hoas/1/support/announcements');

    expect(await screen.findByText('No announcements yet.')).toBeVisible();
  });

  it('is not for an HOA Admin', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedInAsAdmin });
    const { address } = openApp('/hoas/1/support/announcements');

    await waitFor(() => {
      expect(address()).toBe('/requests');
    });
    expect(sent[POSTS]).toBeUndefined();
  });
});
