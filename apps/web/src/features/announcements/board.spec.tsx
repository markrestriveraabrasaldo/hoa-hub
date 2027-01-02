import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  openApp,
  refused,
  signedIn,
  signedInAsGuard,
  signedInWithRole,
  stubBackend,
} from '../../test/open-app.tsx';

const LIST = 'GET announcements?part=showing&page=1';
const NEXT = 'GET announcements?part=showing&page=2';
const COUNT = 'GET announcements/new-count';
const CONTACT = 'GET hoa-contact';
const WATER = {
  id: 4,
  title: 'No water on Saturday',
  text: 'The water company repairs the main line.\n\nPlease store water on Friday night.',
  hasPhoto: false,
  isPinned: false,
  isImportant: false,
  postedOn: '2027-01-02',
  editedOn: null,
  endsOn: null,
  isNew: false,
  places: [],
};
const POOL = { ...WATER, id: 3, title: 'The pool is closed for cleaning', text: 'Until Thursday.' };
const OFFICE = {
  phone: '09175550100',
  email: 'office@example.com',
  place: 'Clubhouse, ground floor',
  weekdays: { open: '08:00', close: '17:00' },
  saturday: null,
  sunday: null,
};
const page = (items: readonly object[], total = items.length) =>
  answer({ items, total, today: '2027-01-02' });
const count = (posts: number) => answer({ count: posts });
const card = (title: string) => screen.findByRole('link', { name: new RegExp(title) });
const tab = () =>
  within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: /^News/ });

describe('the announcements of a member or a guard', () => {
  it('New post: has the number of new posts on the News tab, and marks the post as new in the list', async () => {
    const backend = stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(1),
      // Listing a post marks it seen.
      [LIST]: () => {
        backend.replies[COUNT] = count(0);
        return page([{ ...WATER, isNew: true }, POOL])();
      },
    });
    openApp('/announcements');

    expect(await card('No water on Saturday')).toHaveTextContent('New');
    expect(await card('The pool is closed')).not.toHaveTextContent('New');
    expect(screen.getByText(/1 new since you last looked/)).toBeVisible();
    // The day as a calendar leaf, and the HOA office as the sender.
    expect(await card('The pool is closed')).toHaveTextContent(/Jan\s*2\s*HOA office/);
    // The number is asked for again, and is gone.
    await waitFor(() => {
      expect(tab()).toHaveTextContent(/^News$/);
    });
  });

  it('Seen: no longer marks the post as new the next time the list is opened', async () => {
    const { replies, sent } = stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(1),
      [LIST]: page([{ ...WATER, isNew: true }]),
      'GET announcements/4': answer(WATER),
      [CONTACT]: answer({ contact: null }),
    });
    const { user } = openApp('/announcements');
    expect(await card('No water on Saturday')).toHaveTextContent('New');
    // As the server answers once the post was listed.
    replies[LIST] = page([WATER]);

    // It stays marked while the list is open, also when the app loads it again.
    const loads = sent[LIST]?.length ?? 0;
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => {
      expect(sent[LIST]?.length).toBeGreaterThan(loads);
    });
    expect(await card('No water on Saturday')).toHaveTextContent('New');

    await user.click(await card('No water on Saturday'));
    await user.click(await screen.findByRole('link', { name: 'Back to announcements' }));
    expect(await card('No water on Saturday')).not.toHaveTextContent('New');
  });

  it('Search: finds a post by a word, and says so when there is none', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [LIST]: page([WATER, POOL]),
      [`${LIST}&search=pool`]: page([POOL]),
      [`${LIST}&search=pools`]: page([]),
    });
    const { user } = openApp('/announcements');
    expect(await card('No water on Saturday')).toBeVisible();
    const field = screen.getByLabelText('Search announcements');

    await user.type(field, 'pool');
    expect(await screen.findByText('1 with “pool”.')).toBeVisible();
    expect(screen.queryByText('No water on Saturday')).not.toBeInTheDocument();

    await user.type(field, 's');
    expect(await screen.findByText('No announcement has “pools” in it.')).toBeVisible();

    // The same field all along, also while the whole list comes back.
    await user.clear(field);
    expect(await card('No water on Saturday')).toBeVisible();
    expect(field).toBeInTheDocument();
  });

  it('Search: is not there while nothing was posted', async () => {
    stubBackend({ 'GET auth/me': signedIn, [COUNT]: count(0), [LIST]: page([]) });
    openApp('/announcements');

    expect(await screen.findByText(/has not posted anything yet/)).toBeVisible();
    expect(screen.queryByLabelText('Search announcements')).not.toBeInTheDocument();
  });

  it('says which post is pinned and which is Important, and when one was edited', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [LIST]: page([
        { ...WATER, isPinned: true, isImportant: true },
        { ...POOL, editedOn: '2027-01-03' },
      ]),
    });
    openApp('/announcements');

    expect(await card('No water on Saturday')).toHaveTextContent(/Pinned\s*Important/);
    expect(await card('No water on Saturday')).toHaveTextContent('Posted Jan 2, 2027');
    expect(await card('The pool is closed')).toHaveTextContent('Edited Jan 3, 2027');
  });

  it('No posts yet: says that nothing was posted', async () => {
    stubBackend({ 'GET auth/me': signedIn, [COUNT]: count(0), [LIST]: page([]) });
    openApp('/announcements');

    expect(await screen.findByText(/Your HOA office has not posted anything yet/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /Write the first one/ })).not.toBeInTheDocument();
  });

  it('Many posts: shows 10 at a time, and loads the next 10', async () => {
    const posts = Array.from({ length: 10 }, (_, index) => ({
      ...WATER,
      id: 25 - index,
      title: `Post number ${String(25 - index)}`,
    }));
    const { sent } = stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [LIST]: page(posts, 25),
      [NEXT]: page([{ ...WATER, id: 15, title: 'Post number 15' }], 25),
    });
    const { user } = openApp('/announcements');

    expect(await card('Post number 25')).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(10);
    expect(screen.getByText('Page 1 of 3')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await card('Post number 15')).toBeVisible();
    expect(sent[NEXT]).toHaveLength(1);
  });

  it('says so with a way to try again when the list cannot be loaded', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [LIST]: refused(500, 'server_error', 'Something went wrong. Please try again.'),
    });
    const { user } = openApp('/announcements');

    const again = await screen.findByRole('button', { name: 'Try again' });
    replies[LIST] = page([WATER]);
    await user.click(again);
    expect(await card('No water on Saturday')).toBeVisible();
  });

  it('Guard and a post for residents: gives a guard the list the server gives them, without a bell', async () => {
    stubBackend({ 'GET auth/me': signedInAsGuard, [COUNT]: count(0), [LIST]: page([POOL]) });
    openApp('/announcements');

    expect(await card('The pool is closed')).toBeVisible();
    expect(tab()).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: /Notifications/ })).not.toBeInTheDocument();
    // Ended posts are for admins.
    expect(screen.queryByRole('link', { name: 'Ended' })).not.toBeInTheDocument();
  });

  it('sends a member who asks for the ended posts to the list', async () => {
    stubBackend({ 'GET auth/me': signedIn, [COUNT]: count(0), [LIST]: page([POOL]) });
    const { address } = openApp('/announcements/ended');

    expect(await card('The pool is closed')).toBeVisible();
    expect(address()).toBe('/announcements');
  });

  it('HOA where nobody turned it on: has no News tab and no page', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInWithRole('hoa_member', ['dues', 'gate_passes', 'map']),
    });
    const { address } = openApp('/announcements');

    expect(await screen.findByRole('heading', { level: 1, name: 'Bills' })).toBeVisible();
    expect(address()).toBe('/bills');
    expect(screen.queryByRole('link', { name: /^News/ })).not.toBeInTheDocument();
    expect(sent[COUNT]).toBeUndefined();
    expect(sent[LIST]).toBeUndefined();
  });
});

describe('an opened announcement', () => {
  const POST = 'GET announcements/4';

  it('Member reads a post: shows it with the HOA office contact under it, and no field to answer', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [POST]: answer({ ...WATER, isImportant: true, endsOn: '2027-01-09' }),
      [CONTACT]: answer({ contact: OFFICE }),
    });
    const { user } = openApp('/announcements/4');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'No water on Saturday' }),
    ).toBeVisible();
    expect(screen.getByText(/Please store water on Friday night/)).toBeVisible();
    expect(
      screen.getByText(
        'Greenfield Village HOA office · posted Jan 2, 2027 · shown until Jan 9, 2027',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reply|comment|like/i })).not.toBeInTheDocument();

    expect(await screen.findByRole('heading', { name: 'Questions?' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Open the details of the HOA office' }));
    expect(
      within(screen.getByRole('region', { name: 'HOA office' })).getByRole('link', {
        name: 'Call 0917 555 0100',
      }),
    ).toBeVisible();
  });

  it('HOA without a contact: shows the post without it', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [POST]: answer(WATER),
      [CONTACT]: answer({ contact: null }),
    });
    openApp('/announcements/4');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'No water on Saturday' }),
    ).toBeVisible();
    await waitFor(() => {
      expect(sent[CONTACT]).toBeDefined();
    });
    expect(screen.queryByRole('heading', { name: 'Questions?' })).not.toBeInTheDocument();
  });

  it('Web address in the text, and Text with code in it: shows both as plain text', async () => {
    const text =
      'See https://example.test/pool for the times. <a href="https://example.test">here</a> <script>window.hacked = true</script> <img src=x onerror="window.hacked = true">';
    stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [POST]: answer({ ...WATER, title: '<b>Bold</b> title', text }),
      [CONTACT]: answer({ contact: null }),
    });
    openApp('/announcements/4');

    const letter = await screen.findByRole('article');
    expect(within(letter).getByRole('heading', { name: '<b>Bold</b> title' })).toBeVisible();
    expect(within(letter).getByText(text)).toBeVisible();
    expect(within(letter).queryByRole('link')).not.toBeInTheDocument();
    expect(letter.querySelector('script, img, a')).toBeNull();
    expect(window).not.toHaveProperty('hacked');
  });

  it('Photo does not load for a reader: keeps the title and the text, with a way to try the photo again', async () => {
    const PHOTO = 'GET announcements/4/photo';
    const { replies } = stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [POST]: answer({ ...WATER, hasPhoto: true }),
      [PHOTO]: answer({ url: 'https://files.example.test/one.jpg' }),
      [CONTACT]: answer({ contact: null }),
    });
    const { user } = openApp('/announcements/4');

    const photo = await screen.findByRole('img', { name: 'Attached to this announcement' });
    expect(photo).toHaveAttribute('src', 'https://files.example.test/one.jpg');
    fireEvent.error(photo);

    expect(await screen.findByText('The photo did not load.')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'No water on Saturday' })).toBeVisible();
    expect(screen.getByText(/Please store water on Friday night/)).toBeVisible();

    replies[PHOTO] = answer({ url: 'https://files.example.test/two.jpg' });
    await user.click(screen.getByRole('button', { name: 'Try the photo again' }));
    expect(
      await screen.findByRole('img', { name: 'Attached to this announcement' }),
    ).toHaveAttribute('src', 'https://files.example.test/two.jpg');

    await user.click(screen.getByRole('button', { name: 'See it larger' }));
    const large = within(screen.getByRole('dialog', { name: 'Photo' }));
    expect(
      large.getByRole('img', { name: 'Attached to this announcement, large' }),
    ).toHaveAttribute('src', 'https://files.example.test/two.jpg');
    await user.click(large.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the post when the link to its photo is refused', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [POST]: answer({ ...WATER, hasPhoto: true }),
      'GET announcements/4/photo': refused(404, 'not_found', 'Not found.'),
      [CONTACT]: answer({ contact: null }),
    });
    openApp('/announcements/4');

    expect(await screen.findByText('The photo did not load.')).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'No water on Saturday' })).toBeVisible();
  });

  it('says so when the post is gone, such as one that was deleted or has ended', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      [COUNT]: count(0),
      [POST]: refused(404, 'not_found', 'Not found.'),
      [CONTACT]: answer({ contact: null }),
    });
    openApp('/announcements/4');

    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
});
