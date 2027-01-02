import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  answer,
  done,
  openApp,
  refused,
  signedIn,
  signedInAsAdmin,
  signedInAsGuard,
  signedInWithRole,
  stubBackend,
} from '../../test/open-app.tsx';
import { pickDate, sentDate } from '../../test/pick-date.ts';

const SHOWING = 'GET announcements?part=showing&page=1';
const ENDED = 'GET announcements?part=ended&page=1';
const FACTS = 'GET announcements/about-new';
const POST = 'GET announcements/4';
const SEND = 'POST announcements';
const SAVE = 'PATCH announcements/4';
const ADMIN = {
  audience: 'everyone',
  guardsSee: true,
  hasEnded: false,
  endDatePassed: false,
  endedOn: null,
  postedBy: 'Maria Lim',
  seenBy: { seen: 84, readers: 120 },
};
const WATER = {
  id: 4,
  title: 'No water on Saturday',
  text: 'The water company repairs the main line.',
  hasPhoto: false,
  isPinned: false,
  isImportant: false,
  postedOn: '2027-01-02',
  editedOn: null,
  endsOn: null,
  isNew: false,
  places: [],
  admin: ADMIN,
};
const page = (items: readonly object[]) =>
  answer({ items, total: items.length, today: '2027-01-02' });
const facts = (importantLeft = 3) =>
  answer({ today: '2027-01-02', readers: { everyone: 120, residents: 112 }, importantLeft });
const card = (title: string) => screen.findByRole('link', { name: new RegExp(title) });
const button = (name: string) => screen.getByRole('button', { name });
/** A sheet of the desk, found by its heading. */
function sheetOf(title: string): HTMLElement {
  const sheet = screen.getByRole('heading', { level: 2, name: title }).parentElement;
  if (sheet === null) {
    throw new Error(`No sheet called ${title}`);
  }
  return sheet;
}
const about = () => within(sheetOf('About this post'));
const photo = (bytes = 3) =>
  new File([new Uint8Array(bytes)], 'notice.jpg', { type: 'image/jpeg' });

describe('the announcements of an HOA Admin', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T02:00:00.000Z'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is in the menu of an HOA Admin, and not where announcements are off', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [SHOWING]: page([]) });
    const on = openApp('/announcements');
    expect(await screen.findByRole('heading', { level: 1, name: 'Announcements' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Announcements' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    on.close();

    // HOA where nobody turned it on.
    const { sent } = stubBackend({
      'GET auth/me': signedInWithRole('hoa_admin', ['dues', 'gate_passes', 'map']),
    });
    const off = openApp('/announcements');
    await waitFor(() => {
      expect(off.address()).toBe('/requests');
    });
    expect(screen.queryByRole('link', { name: 'Announcements' })).not.toBeInTheDocument();
    expect(sent[SHOWING]).toBeUndefined();
  });

  it('Count: says how many of the people who may see a post have seen it, without names', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [SHOWING]: page([
        { ...WATER, isPinned: true, isImportant: true, hasPhoto: true, endsOn: '2027-01-09' },
        { ...WATER, id: 3, title: 'General assembly', admin: { ...ADMIN, audience: 'residents' } },
      ]),
    });
    openApp('/announcements');

    const water = await card('No water on Saturday');
    expect(water).toHaveTextContent('84 of 120 have seen it');
    expect(water).toHaveTextContent(/Pinned\s*Everyone\s*Important · emailed\s*Photo/);
    expect(water).toHaveTextContent('Maria Lim · shown until Jan 9, 2027');
    expect(await card('General assembly')).toHaveTextContent('Residents only');
    expect(await card('General assembly')).toHaveTextContent('Maria Lim · no end date');
    expect(screen.getByRole('link', { name: 'New announcement' })).toHaveAttribute(
      'href',
      '/announcements/new',
    );
  });

  it('No posts yet: says so, with the button to write the first one', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [SHOWING]: page([]) });
    openApp('/announcements');

    expect(await screen.findByText(/Nothing is showing now/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Write the first one' })).toHaveAttribute(
      'href',
      '/announcements/new',
    );
  });

  it('Day after the end date, and Ended by hand: lists them under Ended with why they ended', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [SHOWING]: page([WATER]),
      [ENDED]: page([
        {
          ...WATER,
          id: 2,
          title: 'Pool closed',
          endsOn: '2027-01-01',
          admin: { ...ADMIN, hasEnded: true, endDatePassed: true },
        },
        {
          ...WATER,
          id: 1,
          title: 'Road repair',
          admin: { ...ADMIN, hasEnded: true, endedOn: '2026-12-30' },
        },
      ]),
    });
    const { user } = openApp('/announcements');

    await user.click(await screen.findByRole('link', { name: 'Ended' }));
    expect(await card('Pool closed')).toHaveTextContent('Ended on Jan 1, 2027, its end date');
    expect(await card('Road repair')).toHaveTextContent('Ended by an admin on Dec 30, 2026');
    expect(screen.queryByRole('link', { name: /No water on Saturday/ })).not.toBeInTheDocument();
  });

  it('says that nothing has ended yet', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [ENDED]: page([]) });
    openApp('/announcements/ended');

    expect(await screen.findByText(/No post has ended yet/)).toBeVisible();
  });

  it('Form for a post: says not to name residents, and how many people each choice reaches', async () => {
    stubBackend({ 'GET auth/me': signedInAsAdmin, [FACTS]: facts() });
    openApp('/announcements/new');

    expect(await screen.findByText('Do not name residents.')).toBeVisible();
    expect(screen.getByRole('radio', { name: /Everyone/ })).toBeChecked();
    expect(screen.getByText('Residents, guards and admins · 120 people')).toBeVisible();
    expect(screen.getByText('The guards do not see it · 112 people')).toBeVisible();
    expect(
      screen.getByText(/Also emailed, once, to everyone who sees it. 3 of 3 left today/),
    ).toBeVisible();
    expect(screen.getByRole('switch', { name: 'Important' })).not.toBeChecked();
    expect(screen.getByLabelText('Title')).toHaveAttribute('maxlength', '100');
    expect(screen.getByLabelText('Text')).toHaveAttribute('maxlength', '2000');
    expect(
      screen.getByText('Plain text. A web address is shown, but cannot be pressed.'),
    ).toBeVisible();
  });

  it('Admin posts: asks first, sends it once with everything chosen, and opens the post', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [SEND]: answer({ id: 4 }),
      [POST]: answer(WATER),
    });
    const { user, address } = openApp('/announcements/new');

    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');
    await user.type(screen.getByLabelText('Text'), 'The water company repairs the main line.');
    expect(screen.getByText('40 of 2,000')).toBeVisible();
    await user.upload(screen.getByLabelText('Add one photo'), photo());
    await user.click(screen.getByRole('radio', { name: /Residents only/ }));
    await user.click(screen.getByRole('switch', { name: 'Important' }));
    await pickDate(user, 'Show it until', '2027-01-09');
    expect(sentDate('endsOn')).toBe('2027-01-09');

    await user.click(button('Post announcement'));
    // Nothing goes out before the answer.
    const question = screen.getByRole('group', { name: 'Post this to 112 people now?' });
    expect(question).toHaveTextContent('It is emailed at once.');
    expect(sent[SEND]).toBeUndefined();

    replies[SHOWING] = page([WATER]);
    await user.click(within(question).getByRole('button', { name: 'Post now' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No water on Saturday' }),
    ).toBeVisible();
    expect(address()).toBe('/announcements/4');
    expect(sent[SEND]).toEqual([
      {
        title: 'No water on Saturday',
        text: 'The water company repairs the main line.',
        audience: 'residents',
        important: 'true',
        endsOn: '2027-01-09',
        photo: expect.any(File),
        requestKey: expect.stringMatching(/^[\da-f-]{36}$/),
      },
    ]);
  });

  it('Sent twice: sends the same request key again after the network dropped', async () => {
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [POST]: answer(WATER),
    });
    const { user, address } = openApp('/announcements/new');
    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');
    await user.type(screen.getByLabelText('Text'), 'Repairs.');

    await user.click(button('Post announcement'));
    await user.click(button('Post now'));
    // What was typed is still there, and the form can be sent again.
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByLabelText('Title')).toHaveValue('No water on Saturday');

    replies[SEND] = answer({ id: 4 });
    await user.click(button('Post announcement'));
    await user.click(button('Post now'));
    await waitFor(() => {
      expect(address()).toBe('/announcements/4');
    });
    const keys = (sent[SEND] ?? []).map(
      (form) => z.object({ requestKey: z.string() }).parse(form).requestKey,
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('asks again before posting when the admin says no', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedInAsAdmin, [FACTS]: facts() });
    const { user } = openApp('/announcements/new');
    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');

    await user.click(button('Post announcement'));
    expect(screen.getByRole('group', { name: 'Post this to 120 people now?' })).toBeVisible();
    await user.click(button('Cancel'));

    expect(button('Post announcement')).toBeVisible();
    expect(screen.getByLabelText('Title')).toHaveValue('No water on Saturday');
    expect(sent[SEND]).toBeUndefined();
  });

  it('Preview: shows the post as residents will see it, on the list and opened, and sends nothing', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedInAsAdmin, [FACTS]: facts() });
    const { user } = openApp('/announcements/new');
    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');

    await user.click(button('See it first'));
    expect(screen.getByText('Write a title and a text first.')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Text'), 'Please store water.');
    await user.upload(screen.getByLabelText('Add one photo'), photo());
    await user.click(screen.getByRole('switch', { name: 'Important' }));
    await user.click(button('See it first'));

    const preview = within(screen.getByRole('dialog', { name: 'What residents will see' }));
    expect(preview.getByRole('heading', { name: 'No water on Saturday' })).toBeVisible();
    expect(preview.getByText('Important')).toBeVisible();
    expect(preview.getByText('Posted Jan 2, 2027')).toBeVisible();
    expect(preview.getByAltText('Attached to this announcement')).toBeVisible();
    // There is no page to open yet.
    expect(preview.queryByRole('link')).not.toBeInTheDocument();

    await user.click(preview.getByRole('radio', { name: 'When opened' }));
    expect(preview.getByText(/HOA office · posted Jan 2, 2027/)).toBeVisible();
    expect(preview.getByText('Nothing is posted yet.')).toBeVisible();

    await user.click(preview.getByRole('button', { name: 'Close' }));
    expect(screen.getByLabelText('Title')).toHaveValue('No water on Saturday');
    expect(screen.queryByText('Write a title and a text first.')).not.toBeInTheDocument();
    expect(sent[SEND]).toBeUndefined();
  });

  it('Search: looks in the part that is open', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [ENDED]: page([WATER]),
      [`${ENDED}&search=pool`]: page([]),
    });
    const { user } = openApp('/announcements/ended');
    expect(await card('No water on Saturday')).toBeVisible();

    await user.type(screen.getByLabelText('Search announcements'), 'pool');

    expect(await screen.findByText('No announcement here has “pool” in it.')).toBeVisible();
  });

  it('Missing or too long: says at the field what to change', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [SEND]: refused(400, 'invalid_input', 'Check the form.', [
        { field: 'title', message: 'Enter a title.' },
        { field: 'text', message: 'Use at most 2,000 characters.' },
        { field: 'endsOn', message: 'Choose today or a later day.' },
      ]),
    });
    const { user, address } = openApp('/announcements/new');

    await user.click(await screen.findByRole('button', { name: 'Post announcement' }));
    await user.click(button('Post now'));

    expect(await screen.findByText('Enter a title.')).toBeVisible();
    expect(screen.getByLabelText('Title')).toHaveAccessibleDescription(/Enter a title\./);
    expect(screen.getByLabelText('Text')).toHaveAccessibleDescription(
      /Use at most 2,000 characters\./,
    );
    expect(screen.getByText('Choose today or a later day.')).toBeVisible();
    expect(button('Post announcement')).toBeVisible();
    expect(address()).toBe('/announcements/new');
  });

  it('Leaving the form: asks when something was typed or switched on', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [SHOWING]: page([WATER]),
    });
    const { user, address } = openApp('/announcements/new');
    await user.click(await screen.findByRole('switch', { name: 'Important' }));
    await user.click(screen.getByRole('link', { name: 'Back to announcements' }));
    expect(screen.getByRole('dialog', { name: 'Leave this announcement?' })).toBeVisible();
    await user.click(button('Stay here'));
    expect(address()).toBe('/announcements/new');

    await user.click(screen.getByRole('switch', { name: 'Important' }));
    await user.click(screen.getByRole('link', { name: 'Back to announcements' }));
    await waitFor(() => {
      expect(address()).toBe('/announcements');
    });
  });

  it('Photo that is too big: refuses it in the form, before anything is uploaded', async () => {
    const { sent } = stubBackend({ 'GET auth/me': signedInAsAdmin, [FACTS]: facts() });
    const { user } = openApp('/announcements/new');
    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');
    await user.type(screen.getByLabelText('Text'), 'Repairs.');
    await user.upload(screen.getByLabelText('Add one photo'), photo(10 * 1024 * 1024 + 1));

    await user.click(button('Post announcement'));
    await user.click(button('Post now'));

    expect(await screen.findByText('Use a file of at most 10 MB.')).toBeVisible();
    expect(sent[SEND]).toBeUndefined();
  });

  it('File that is not a picture, and Storage is down: says what the server said', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [SEND]: refused(400, 'invalid_input', 'Check the form.', [
        { field: 'photo', message: 'Use a JPEG or PNG photo.' },
      ]),
    });
    const { user } = openApp('/announcements/new');
    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');
    await user.upload(screen.getByLabelText('Add one photo'), photo());

    await user.click(button('Post announcement'));
    await user.click(button('Post now'));
    expect(await screen.findByText('Use a JPEG or PNG photo.')).toBeVisible();

    replies[SEND] = refused(503, 'photo_not_saved', 'The photo could not be saved. Try again.');
    await user.click(button('Post announcement'));
    await user.click(button('Post now'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The photo could not be saved. Try again.',
    );
    expect(screen.getByLabelText('Title')).toHaveValue('No water on Saturday');
  });

  it('Fourth Important post of a day: has no Important switch once 3 went out, and says what the server said', async () => {
    const { replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(1),
      [SEND]: refused(
        409,
        'too_many_important',
        'Your HOA has posted 3 Important announcements today. Post this one without Important, or tomorrow.',
      ),
    });
    const { user } = openApp('/announcements/new');
    await user.type(await screen.findByLabelText('Title'), 'No water on Saturday');
    await user.type(screen.getByLabelText('Text'), 'Repairs.');
    expect(screen.getByText(/1 of 3 left today/)).toBeVisible();
    await user.click(screen.getByRole('switch', { name: 'Important' }));

    // Another admin posted the third one in the meantime.
    replies[FACTS] = facts(0);
    await user.click(button('Post announcement'));
    await user.click(button('Post now'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your HOA has posted 3 Important announcements today.',
    );
    expect(await screen.findByText(/The next one can go out tomorrow/)).toBeVisible();
    expect(screen.queryByRole('switch', { name: 'Important' })).not.toBeInTheDocument();
  });

  it.each([
    ['a member', signedIn],
    ['a guard', signedInAsGuard],
  ])('Member or guard tries to post: sends %s from the form to the list', async (_, me) => {
    const { sent } = stubBackend({
      'GET auth/me': me,
      'GET announcements/new-count': answer({ count: 0 }),
      [SHOWING]: page([]),
    });
    const { address } = openApp('/announcements/new');

    expect(await screen.findByText(/has not posted anything yet/)).toBeVisible();
    expect(address()).toBe('/announcements');
    expect(sent[FACTS]).toBeUndefined();
  });
});

describe('one announcement of an HOA Admin', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T02:00:00.000Z'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('No names: shows the post as readers see it, with the count and no reader', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [POST]: answer({ ...WATER, isImportant: true, endsOn: '2027-01-09' }),
    });
    openApp('/announcements/4');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'No water on Saturday' }),
    ).toBeVisible();
    const sheet = sheetOf('About this post');
    expect(sheet).toHaveTextContent(/Who sees it\s*Everyone/);
    expect(sheet).toHaveTextContent(/Important\s*Yes, emailed/);
    expect(sheet).toHaveTextContent(/Posted by\s*Maria Lim/);
    expect(sheet).toHaveTextContent(/Shown until\s*Jan 9, 2027/);
    expect(sheet).toHaveTextContent(/Seen by\s*84 of 120/);
    // Nothing leads to a list of readers.
    expect(about().queryByRole('link', { name: /seen/i })).not.toBeInTheDocument();
    expect(about().getAllByRole('link')).toHaveLength(1);
    expect(about().getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/announcements/4/edit',
    );
  });

  it('Pinning another one: pins a post and takes the pin off', async () => {
    const PIN = 'PUT announcements/4/pin';
    const backend = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [POST]: answer(WATER),
      [PIN]: () => {
        backend.replies[POST] = answer({ ...WATER, isPinned: true });
        return done();
      },
    });
    const { user } = openApp('/announcements/4');

    await user.click(await screen.findByRole('button', { name: 'Pin to the top' }));
    await user.click(await screen.findByRole('button', { name: 'Take the pin off' }));

    expect(backend.sent[PIN]).toEqual([{ isPinned: true }, { isPinned: false }]);
  });

  it('Ended by hand, and Shown again: ends a post and shows it again', async () => {
    const END = 'POST announcements/4/end';
    const SHOW = 'POST announcements/4/show';
    const backend = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [POST]: answer(WATER),
      [END]: () => {
        backend.replies[POST] = answer({
          ...WATER,
          admin: { ...ADMIN, hasEnded: true, endedOn: '2027-01-02' },
        });
        return done();
      },
      [SHOW]: () => {
        backend.replies[POST] = answer(WATER);
        return done();
      },
    });
    const { user } = openApp('/announcements/4');

    await user.click(await screen.findByRole('button', { name: 'End it now' }));
    expect(await screen.findByText(/Ended. Only admins see it now/)).toBeVisible();
    expect(sheetOf('About this post')).toHaveTextContent(/Ended\s*By an admin on Jan 2, 2027/);
    // An ended post is not pinned.
    expect(screen.queryByRole('button', { name: 'Pin to the top' })).not.toBeInTheDocument();

    await user.click(button('Show it again'));
    expect(await screen.findByRole('button', { name: 'End it now' })).toBeVisible();
    expect(backend.sent[END]).toHaveLength(1);
    expect(backend.sent[SHOW]).toHaveLength(1);
  });

  it('Day after the end date: says that a post past its end date needs a new date to show again', async () => {
    stubBackend({
      'GET auth/me': signedInAsAdmin,
      [POST]: answer({
        ...WATER,
        endsOn: '2027-01-01',
        admin: { ...ADMIN, hasEnded: true, endDatePassed: true },
      }),
    });
    openApp('/announcements/4');

    expect(
      await screen.findByText(/To show it again, edit it and choose a new end date, or none/),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Show it again' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'End it now' })).not.toBeInTheDocument();
  });

  it('Deleted post: asks first, deletes it and goes back to the list', async () => {
    const DELETE = 'DELETE announcements/4';
    const { sent, replies } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [POST]: answer(WATER),
      [SHOWING]: page([]),
    });
    const { user, address } = openApp('/announcements/4');

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const question = screen.getByRole('group', { name: 'Delete this announcement?' });
    expect(question).toHaveTextContent('It is gone for everyone, with its photo.');
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(sent[DELETE]).toBeUndefined();

    replies[DELETE] = done;
    await user.click(button('Delete'));
    await user.click(
      within(screen.getByRole('group', { name: 'Delete this announcement?' })).getByRole('button', {
        name: 'Delete',
      }),
    );
    expect(await screen.findByText(/Nothing is showing now/)).toBeVisible();
    expect(address()).toBe('/announcements');
    expect(sent[DELETE]).toHaveLength(1);
  });

  it('Two admins edit the same post: says so when a change is refused, and loads the post again', async () => {
    const END = 'POST announcements/4/end';
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [POST]: answer(WATER),
      [END]: refused(404, 'not_found', 'Not found.'),
    });
    const { user } = openApp('/announcements/4');
    await user.click(await screen.findByRole('button', { name: 'End it now' }));

    expect(await screen.findByRole('alert')).toBeVisible();
    await waitFor(() => {
      expect(sent[POST]?.length).toBeGreaterThan(1);
    });
  });
});

describe('editing an announcement', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T02:00:00.000Z'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('Edited post, and Edit tries to change who sees it: changes the words, and has no field for who sees it or Important', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [POST]: answer({ ...WATER, admin: { ...ADMIN, audience: 'residents' } }),
      [SAVE]: done,
    });
    const { user, address } = openApp('/announcements/4/edit');

    const title = await screen.findByLabelText('Title');
    expect(title).toHaveValue('No water on Saturday');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    const fixed = sheetOf('How it went out');
    expect(fixed).toHaveTextContent(/Who sees it\s*Residents only/);
    expect(fixed).toHaveTextContent(/Important\s*No/);
    expect(fixed).toHaveTextContent('cannot be changed');
    expect(fixed).toHaveTextContent('Do not name residents.');

    await user.clear(title);
    await user.type(title, 'No water on Sunday');
    await user.click(button('Save changes'));

    await waitFor(() => {
      expect(address()).toBe('/announcements/4');
    });
    expect(sent[SAVE]).toEqual([
      {
        title: 'No water on Sunday',
        text: 'The water company repairs the main line.',
        endsOn: '',
        photoChange: 'keep',
      },
    ]);
  });

  it('Photo removed by an edit, and Photo replaced by an edit: says what happens to the photo', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [POST]: answer({ ...WATER, hasPhoto: true }),
      'GET announcements/4/photo': answer({ url: 'https://files.example.test/one.jpg' }),
      [SAVE]: done,
    });
    const first = openApp('/announcements/4/edit');
    expect(await screen.findByRole('img', { name: 'Attached to this announcement' })).toBeVisible();
    await first.user.click(button('Remove the photo'));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText(/The photo is removed when you save/)).toBeVisible();
    await first.user.click(button('Save changes'));
    await waitFor(() => {
      expect(sent[SAVE]).toHaveLength(1);
    });
    first.close();

    const second = openApp('/announcements/4/edit');
    await second.user.upload(await screen.findByLabelText('Choose another photo'), photo());
    await second.user.click(button('Save changes'));
    await waitFor(() => {
      expect(sent[SAVE]).toHaveLength(2);
    });

    expect(sent[SAVE]).toEqual([
      expect.objectContaining({ photoChange: 'remove' }),
      expect.objectContaining({ photoChange: 'replace', photo: expect.any(File) }),
    ]);
  });

  it('Typo fixed in an ended post: keeps an end date that has passed, and can take it off', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [POST]: answer({
        ...WATER,
        endsOn: '2027-01-01',
        admin: { ...ADMIN, hasEnded: true, endDatePassed: true },
      }),
      [SAVE]: done,
    });
    const { user } = openApp('/announcements/4/edit');

    await user.type(await screen.findByLabelText('Title'), '!');
    expect(sentDate('endsOn')).toBe('2027-01-01');
    await user.click(button('Save changes'));
    await waitFor(() => {
      expect(sent[SAVE]).toEqual([
        expect.objectContaining({ title: 'No water on Saturday!', endsOn: '2027-01-01' }),
      ]);
    });
  });

  it('Shown again: takes the end date off, or says what the server said about a date in the past', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedInAsAdmin,
      [FACTS]: facts(),
      [POST]: answer({
        ...WATER,
        endsOn: '2027-01-09',
        admin: { ...ADMIN, hasEnded: true, endedOn: '2027-01-02' },
      }),
      [SAVE]: refused(400, 'invalid_input', 'Check the form.', [
        { field: 'endsOn', message: 'Choose today or a later day.' },
      ]),
    });
    const { user } = openApp('/announcements/4/edit');

    expect(await screen.findByText(/An admin ended this post/)).toBeVisible();
    await user.click(button('Take the end date off'));
    expect(sentDate('endsOn')).toBe('');
    expect(screen.getByText('It shows until an admin ends it.')).toBeVisible();

    await user.click(button('Save changes'));
    expect(await screen.findByText('Choose today or a later day.')).toBeVisible();
    expect(sent[SAVE]).toEqual([expect.objectContaining({ endsOn: '' })]);
  });

  it('Member or guard tries to change a post: sends a member from the edit form to the post', async () => {
    stubBackend({
      'GET auth/me': signedIn,
      'GET announcements/new-count': answer({ count: 0 }),
      [POST]: answer({ ...WATER, admin: undefined }),
      'GET hoa-contact': answer({ contact: null }),
    });
    const { address } = openApp('/announcements/4/edit');

    expect(
      await screen.findByRole('heading', { level: 2, name: 'No water on Saturday' }),
    ).toBeVisible();
    expect(address()).toBe('/announcements/4');
    expect(screen.queryByRole('button', { name: /Delete|End it now|Pin/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/have seen it|Seen by/)).not.toBeInTheDocument();
  });
});
