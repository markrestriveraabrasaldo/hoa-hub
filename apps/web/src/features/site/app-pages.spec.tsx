import { configure, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  answer,
  done,
  openApp,
  PEDRO_ACCOUNT,
  refused,
  signedIn,
  signedInAsProductOwner,
  stubBackend,
} from '../../test/open-app.tsx';
import { SITE_CONTENT } from '../../test/site-content.ts';

// The public pages and this screen are files of their own, read when a page first asks for them.
// On a slow machine that takes longer than the second a test waits by default.
configure({ asyncUtilTimeout: 5000 });

const DRAFT = 'GET site/draft';
const SAVE = 'PUT site/draft';
const DROP = 'DELETE site/draft';
const LIVE = 'POST site/publish';
const VERSIONS = 'GET site/versions?page=1&pageSize=50';
const BY_SAM = { id: 4, publishedAt: '2026-12-15T04:00:00.000Z', publishedBy: 'Sam Navarro' };
const draft = (more: object = {}) =>
  answer({ content: SITE_CONTENT, savedAt: null, live: BY_SAM, ...more });
const neverLive = draft({ savedAt: '2026-12-14T04:00:00.000Z', live: null });
const owner = (more: Record<string, ReturnType<typeof answer>>) =>
  stubBackend({
    'GET auth/me': signedInAsProductOwner,
    'GET auth/account': answer(PEDRO_ACCOUNT),
    'GET site': answer({ site: null }),
    ...more,
  });
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const title = () => screen.findByRole('heading', { level: 1, name: 'App and pages' });

describe('changing the pages', () => {
  it('A Product Owner changes a text: it is kept as a draft, and the screen says nobody sees it yet', async () => {
    const { sent, replies } = owner({ [DRAFT]: draft(), [SAVE]: done });
    const { user } = openApp('/app-pages');

    expect(
      await screen.findByText(/^Live since Dec 15, 2026.* Everyone sees this version\.$/),
    ).toBeVisible();
    // Nothing to save or to put live before anything changed.
    expect(await button('Draft saved')).toHaveAttribute('aria-disabled', 'true');
    expect(await button('Nothing new to put live')).toHaveAttribute('aria-disabled', 'true');

    const name = screen.getByLabelText('App name');
    expect(name).toHaveValue('Maple Grove App');
    await user.clear(name);
    await user.type(name, 'Aspen App');
    expect(screen.getByText('Your last changes are not saved yet.')).toBeVisible();

    replies[DRAFT] = draft({ savedAt: '2026-12-20T04:00:00.000Z' });
    await user.click(await button('Save draft'));

    expect(await button('Draft saved')).toBeVisible();
    expect(sent[SAVE]).toEqual([
      { ...SITE_CONTENT, details: { ...SITE_CONTENT.details, name: 'Aspen App' } },
    ]);
    expect(
      await screen.findByText(
        /^You have changes that people can’t see yet\. The version of Dec 15, 2026/,
      ),
    ).toBeVisible();
    expect(sent[LIVE]).toBeUndefined();
  });

  it('changes a text of the home page and a part of the privacy policy', async () => {
    const { sent } = owner({ [DRAFT]: draft(), [SAVE]: done });
    const { user } = openApp('/app-pages/home');

    const line = await screen.findByLabelText('Big line at the top');
    await user.clear(line);
    await user.type(line, 'Welcome to the village');
    await user.click(screen.getByRole('link', { name: 'Privacy policy' }));

    // What was typed on the other tab is still there.
    await user.click(await button(/In short/));
    const text = screen.getByLabelText('Text');
    await user.clear(text);
    await user.type(text, 'We keep little.');
    // The words show beside the field as they will read on the page.
    expect(screen.getByText('How it reads').parentElement).toHaveTextContent(
      'How it readsIn shortWe keep little.',
    );
    await user.click(await button('Save draft'));

    await waitFor(() => {
      expect(sent[SAVE]).toHaveLength(1);
    });
    expect(sent[SAVE]?.[0]).toMatchObject({
      home: { title: 'Welcome to the village' },
      privacy: [{ title: 'In short', text: 'We keep little.' }, { title: 'What we keep' }],
    });
  });

  it('adds, moves and removes a part of the terms', async () => {
    const { sent } = owner({ [DRAFT]: draft(), [SAVE]: done });
    const { user } = openApp('/app-pages/terms');

    await user.click(await button(/Emergencies/));
    await user.click(await button('Move up'));
    await user.click(await button('Add a part'));
    await user.type(screen.getByLabelText('Title'), 'Changes');
    await user.type(screen.getByLabelText('Text'), 'We tell you first.');
    await user.click(await button(/Your account/));
    await user.click(await button('Remove this part'));
    await user.click(await button('Save draft'));

    await waitFor(() => {
      expect(sent[SAVE]).toHaveLength(1);
    });
    expect(sent[SAVE]?.[0]).toMatchObject({
      terms: [
        { title: 'Emergencies', text: 'This app is not for emergencies.', isFact: false },
        { title: 'Changes', text: 'We tell you first.', isFact: false },
      ],
    });
  });

  it('How it will look: the draft opens as the page, and the way back is on it', async () => {
    const { sent, replies } = owner({ [DRAFT]: draft(), [SAVE]: done });
    const { user, address } = openApp('/app-pages');

    const name = await screen.findByLabelText('App name');
    await user.clear(name);
    await user.type(name, 'Aspen App');
    replies[DRAFT] = draft({
      content: { ...SITE_CONTENT, details: { ...SITE_CONTENT.details, name: 'Aspen App' } },
      savedAt: '2026-12-20T04:00:00.000Z',
    });
    await user.click(await button('See the whole page'));

    // It is saved first, so the page shows what was typed. Nothing went live.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your village, in one app' }),
    ).toBeVisible();
    expect(address()).toBe('/app-pages/see/draft/home');
    expect(screen.getByText('One place for Aspen App.')).toBeVisible();
    expect(sent[SAVE]).toHaveLength(1);
    expect(sent[LIVE]).toBeUndefined();

    const bar = screen.getByRole('navigation', { name: 'This preview' });
    expect(within(bar).getByText('Your draft')).toBeVisible();
    await user.click(within(bar).getByRole('link', { name: 'Privacy policy' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
    expect(screen.getByText('Not live yet')).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Back to editing' }));
    expect(await title()).toBeVisible();
  });

  it('Dropping the draft: asks first, and the fields go back to what is live', async () => {
    const { sent, replies } = owner({
      [DRAFT]: draft({
        content: { ...SITE_CONTENT, details: { ...SITE_CONTENT.details, name: 'Aspen App' } },
        savedAt: '2026-12-20T04:00:00.000Z',
      }),
      [DROP]: done,
    });
    const { user } = openApp('/app-pages');

    expect(await screen.findByLabelText('App name')).toHaveValue('Aspen App');
    await user.click(await button('Drop my changes'));
    expect(
      screen.getByText('Drop your changes? The fields go back to the version that is live.'),
    ).toBeVisible();
    expect(sent[DROP]).toBeUndefined();

    replies[DRAFT] = draft();
    await user.click(await button('Drop my changes'));

    await waitFor(() => {
      expect(screen.getByLabelText('App name')).toHaveValue('Maple Grove App');
    });
    expect(sent[DROP]).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Drop my changes' })).not.toBeInTheDocument();
  });

  it('asks before leaving with changes that are not saved', async () => {
    owner({ [DRAFT]: draft() });
    const { user, address } = openApp('/app-pages');

    await user.type(await screen.findByLabelText('App name'), ' 2');
    await user.click(screen.getByRole('link', { name: 'Estates and areas' }));

    expect(
      await screen.findByText(
        'Leave without saving? What you typed since the last save will be lost.',
      ),
    ).toBeVisible();
    await user.click(await button('Stay here'));
    expect(address()).toBe('/app-pages');
    expect(screen.getByLabelText('App name')).toHaveValue('Maple Grove App 2');
  });

  it('Someone else: a member does not get the screen, and the draft is not asked for', async () => {
    const { sent } = stubBackend({
      'GET auth/me': signedIn,
      'GET site': answer({ site: null }),
      [DRAFT]: refused(403, 'forbidden', 'You are not allowed to do this.'),
    });
    const { address } = openApp('/app-pages');

    await waitFor(() => {
      expect(address()).not.toBe('/app-pages');
    });
    expect(screen.queryByRole('heading', { name: 'App and pages' })).not.toBeInTheDocument();
    expect(sent[DRAFT]).toBeUndefined();
  });

  it('Too long: a field stops at its limit, and what the backend refuses is said beside the field', async () => {
    owner({
      [DRAFT]: draft(),
      [SAVE]: refused(400, 'invalid_input', 'Check the marked fields.', [
        { field: 'details.name', message: 'Use 40 characters or fewer.' },
      ]),
    });
    const { user } = openApp('/app-pages');

    const name = await screen.findByLabelText('App name');
    expect(name).toHaveAttribute('maxlength', '40');
    expect(screen.getByLabelText('Address')).toHaveAttribute('maxlength', '300');
    await user.type(name, ' 2');
    await user.click(await button('Save draft'));

    expect(await screen.findByText('Use 40 characters or fewer.')).toBeVisible();
    expect(await button('Save draft')).toBeVisible();
  });
});

describe('putting the pages live', () => {
  it('The first time: it goes live, and nobody is told', async () => {
    const { sent, replies } = owner({ [DRAFT]: neverLive, [LIVE]: done });
    const { user } = openApp('/app-pages');

    expect(
      await screen.findByText(
        'Not live yet. Visitors to the site get the sign-in form until you put it live.',
      ),
    ).toBeVisible();
    await user.click(await button('Put live'));
    expect(screen.getByRole('heading', { name: 'Put these pages live?' })).toBeVisible();
    // There is nobody to tell about a first version.
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

    replies[DRAFT] = draft();
    await user.click(await button('Put live'));

    expect(await screen.findByText('The pages are live.')).toBeVisible();
    expect(sent[LIVE]).toEqual([{ tellEveryone: false }]);
    expect(sent[SAVE]).toBeUndefined();
  });

  it('A detail is empty: names what is empty, and nothing is sent', async () => {
    const { sent } = owner({
      [DRAFT]: draft({
        content: {
          ...SITE_CONTENT,
          details: { ...SITE_CONTENT.details, supportEmail: '', address: '' },
        },
        savedAt: '2026-12-14T04:00:00.000Z',
        live: null,
      }),
      [LIVE]: done,
    });
    const { user, address } = openApp('/app-pages/home');

    await user.click(await button('Put live'));

    expect(
      await screen.findByText(
        'Some details are still empty. Fill in support email and address under Name and contact first.',
      ),
    ).toBeVisible();
    expect(sent[LIVE]).toBeUndefined();
    await user.click(await button('Fill them in'));
    expect(await screen.findByLabelText('Support email')).toHaveValue('');
    expect(address()).toBe('/app-pages');
  });

  it('says what the backend refused', async () => {
    owner({
      [DRAFT]: draft({ savedAt: '2026-12-20T04:00:00.000Z' }),
      [LIVE]: refused(409, 'nothing_changed', 'Nothing changed since the version that is live.'),
    });
    const { user } = openApp('/app-pages');

    await user.click(await button('Put live'));
    await user.click(await button('Put live'));

    expect(
      await screen.findByText('Nothing changed since the version that is live.'),
    ).toBeVisible();
  });

  it('Earlier versions: each is listed with when it went live, can be read, and can be the draft again', async () => {
    const { sent, replies } = owner({
      [DRAFT]: draft(),
      [SAVE]: done,
      [VERSIONS]: answer({
        items: [BY_SAM, { id: 3, publishedAt: '2026-11-02T04:00:00.000Z', publishedBy: null }],
        total: 2,
      }),
      'GET site/versions/3': answer({
        content: { ...SITE_CONTENT, details: { ...SITE_CONTENT.details, name: 'Old Name' } },
        policyAt: '2026-11-02T04:00:00.000Z',
      }),
    });
    const { user, address } = openApp('/app-pages/versions');

    const list = within(await screen.findByRole('list', { name: 'Earlier versions' }));
    const rows = list.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/Dec 15, 2026.*Live now · Put live by Sam Navarro/);
    expect(rows[1]).toHaveTextContent(/Nov 2, 2026.*Put live by someone who has left/);
    // The version that is live is the draft already: only the older one can be taken.
    expect(list.getAllByRole('button')).toHaveLength(1);

    replies[DRAFT] = draft({
      content: { ...SITE_CONTENT, details: { ...SITE_CONTENT.details, name: 'Old Name' } },
      savedAt: '2026-12-20T04:00:00.000Z',
    });
    await user.click(list.getByRole('button', { name: /^Use the version of Nov 2, 2026/ }));
    await waitFor(() => {
      expect(sent[SAVE]).toHaveLength(1);
    });
    expect(sent[SAVE]?.[0]).toMatchObject({ details: { name: 'Old Name' } });

    const read = await screen.findAllByRole('link', { name: 'Read it' });
    await user.click(read[1] ?? screen.getByRole('main'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
    expect(address()).toBe('/app-pages/see/3/privacy');
    expect(screen.getByText('In effect from November 2, 2026')).toBeVisible();
  });
});

describe('telling people about a change', () => {
  it('An important change: “Tell everyone in the app” is ticked, and the backend is told so', async () => {
    const { sent, replies } = owner({ [DRAFT]: draft(), [SAVE]: done, [LIVE]: done });
    const { user } = openApp('/app-pages');

    await user.type(await screen.findByLabelText('App name'), ' 2');
    await user.click(await button('Put live'));
    expect(screen.getByRole('checkbox', { name: 'Tell everyone in the app' })).toBeChecked();
    replies[DRAFT] = draft();
    await user.click(await button('Put live'));

    expect(
      await screen.findByText('The pages are live. Everyone got a line in their notifications.'),
    ).toBeVisible();
    // What was typed is saved first, then it goes live.
    expect(sent[SAVE]).toHaveLength(1);
    expect(sent[LIVE]).toEqual([{ tellEveryone: true }]);
  });

  it('A typing mistake: with the tick off, nobody is told', async () => {
    const { sent, replies } = owner({
      [DRAFT]: draft({ savedAt: '2026-12-20T04:00:00.000Z' }),
      [LIVE]: done,
    });
    const { user } = openApp('/app-pages');

    await user.click(await button('Put live'));
    await user.click(screen.getByRole('checkbox', { name: 'Tell everyone in the app' }));
    replies[DRAFT] = draft();
    await user.click(await button('Put live'));

    expect(await screen.findByText('The pages are live.')).toBeVisible();
    expect(sent[LIVE]).toEqual([{ tellEveryone: false }]);
  });
});
