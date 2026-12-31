import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createAccount, signInCookie } from '../../test/accounts.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { estates } from '../auth/auth.schema.js';
import { DEFAULT_SITE } from './default-site.js';
import { type SiteContent, siteContentSchema } from './site-content.js';

const testDatabase = openTestDatabase();
const DETAILS = {
  name: 'Village Gate',
  runBy: 'Village Gate Software',
  supportEmail: 'help@example.com',
  officer: 'Ana Reyes',
  address: '1 Maple Street, Greenfield',
};
const FILLED: SiteContent = { ...DEFAULT_SITE, details: DETAILS };
const liveSchema = z.object({
  site: z.object({ content: siteContentSchema, policyAt: z.string() }).nullable(),
});
const draftSchema = z.object({
  content: siteContentSchema,
  savedAt: z.string().nullable(),
  live: z
    .object({ id: z.number(), publishedAt: z.string(), publishedBy: z.string().nullable() })
    .nullable(),
});
const versionsSchema = z.object({
  items: z.array(z.object({ id: z.number(), publishedBy: z.string().nullable() })),
  total: z.number(),
});
const bellSchema = z.object({
  items: z.array(z.object({ id: z.number(), kind: z.string(), isNew: z.boolean() })),
});
const withTitle = (title: string): SiteContent => ({
  ...FILLED,
  home: { ...FILLED.home, title },
});

/** The public-pages and app-and-pages specs. */
describe('the public pages', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let owner: string;
  let ownerId: number;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 1']);
    const account = await createAccount(testApp.auth, testDatabase.db, 'Olive Owner', {
      productOwner: true,
    });
    ownerId = account.accountId;
    owner = await signInCookie(testApp.auth, account.email);
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const as = async (name: string, role: 'hoa_admin' | 'hoa_member' | 'security') => {
    const lotId = role === 'hoa_member' ? greenfield.lotIds[0] : undefined;
    const person = {
      name,
      role,
      hoaId: greenfield.hoaId,
      ...(lotId === undefined ? {} : { lotId }),
    };
    return (await signedInAs(testDatabase, testApp.auth, person)).cookie;
  };
  const estateAdmin = async (name: string) => {
    const [estate] = await testDatabase.db
      .insert(estates)
      .values({ name: 'Greenwoods Estate' })
      .returning();
    const person = { name, role: 'estate_admin' as const, estateId: estate?.id ?? 0 };
    return (await signedInAs(testDatabase, testApp.auth, person)).cookie;
  };
  const live = async () => liveSchema.parse((await testApp.send('GET', 'site')).body).site;
  const draft = async () =>
    draftSchema.parse((await testApp.send('GET', 'site/draft', { cookie: owner })).body);
  const versions = async () =>
    versionsSchema.parse((await testApp.send('GET', 'site/versions', { cookie: owner })).body);
  const save = (content: object = FILLED, cookie: string | null = owner) =>
    testApp.send('PUT', 'site/draft', { ...(cookie === null ? {} : { cookie }), body: content });
  const publish = (tellEveryone = false, cookie: string | null = owner) =>
    testApp.send('POST', 'site/publish', {
      ...(cookie === null ? {} : { cookie }),
      body: { tellEveryone },
    });
  const bell = async (cookie: string) =>
    bellSchema.parse((await testApp.send('GET', 'notifications', { cookie })).body).items;
  const changeAndPublish = async (tellEveryone: boolean) => {
    await save();
    await publish(tellEveryone);
    await save(withTitle('Welcome home'));
    return publish(tellEveryone);
  };

  describe('changing the pages', () => {
    it('starts from the texts of the app, with the details empty', async () => {
      expect(await draft()).toEqual({ content: DEFAULT_SITE, savedAt: null, live: null });
    });

    it('a Product Owner changes a text: the draft holds it and the public sees nothing new', async () => {
      expect((await save(withTitle('Welcome home'))).status).toBe(204);

      const saved = await draft();
      expect(saved.content.home.title).toBe('Welcome home');
      expect(saved.savedAt).not.toBeNull();
      expect(await live()).toBeNull();
    });

    it('keeps one draft: the last save wins', async () => {
      await save(withTitle('First'));
      await save(withTitle('Second'));

      expect((await draft()).content.home.title).toBe('Second');
    });

    it('takes two first saves at the same moment: the one that comes last wins, and neither fails', async () => {
      // Someone else's first save, not finished yet: this save cannot see it, and has to wait for it.
      const other = await testDatabase.pool.connect();
      try {
        await other.query('BEGIN');
        await other.query('INSERT INTO site_versions (content, account_id) VALUES ($1, $2)', [
          JSON.stringify(withTitle('Theirs')),
          ownerId,
        ]);
        const mine = save(withTitle('Mine'));
        await new Promise((resolve) => {
          setTimeout(resolve, 300);
        });
        await other.query('COMMIT');

        expect((await mine).status).toBe(204);
      } finally {
        other.release();
      }
      expect((await draft()).content.home.title).toBe('Mine');
    });

    it('dropping the draft shows what is live again', async () => {
      await save();
      await publish();
      await save(withTitle('Not this'));

      expect((await testApp.send('DELETE', 'site/draft', { cookie: owner })).status).toBe(204);

      const now = await draft();
      expect(now.savedAt).toBeNull();
      expect(now.content.home.title).toBe(DEFAULT_SITE.home.title);
    });

    it('someone else: every other role and a stranger are refused the draft', async () => {
      await save();
      const others: [string, number][] = [
        [await as('Maria Lim', 'hoa_admin'), 403],
        [await as('Juan Cruz', 'hoa_member'), 403],
        [await as('Rico Santos', 'security'), 403],
        // To an estate, what is not for estates does not exist.
        [await estateAdmin('Elena Park'), 404],
      ];
      for (const [cookie, refused] of others) {
        expect((await testApp.send('GET', 'site/draft', { cookie })).status).toBe(refused);
        expect((await save(withTitle('Mine now'), cookie)).status).toBe(refused);
        expect((await testApp.send('DELETE', 'site/draft', { cookie })).status).toBe(refused);
      }
      expect((await testApp.send('GET', 'site/draft')).status).toBe(401);
      expect((await save(withTitle('Mine now'), null)).status).toBe(401);
      expect((await draft()).content.home.title).toBe(DEFAULT_SITE.home.title);
    });

    it('too long: a text over its limit is refused, and so is a field the pages do not have', async () => {
      const long = await save(withTitle('x'.repeat(61)));
      expect(long.status).toBe(400);
      expect(long.body).toMatchObject({ fields: [{ field: 'home.title' }] });

      expect((await save({ ...FILLED, script: 'alert(1)' })).status).toBe(400);
      expect((await save({ ...FILLED, home: { ...FILLED.home, extra: 'x' } })).status).toBe(400);
      expect((await save({ ...FILLED, privacy: [] })).status).toBe(400);
      const email = await save({
        ...FILLED,
        details: { ...DETAILS, supportEmail: 'not an email' },
      });
      expect(email.status).toBe(400);
      expect((await draft()).savedAt).toBeNull();
    });
  });

  describe('putting the pages live', () => {
    it('the first time: everyone sees the pages, dated that day', async () => {
      await save();
      const before = Date.now();

      expect((await publish()).status).toBe(204);

      const site = await live();
      expect(site?.content).toEqual(FILLED);
      expect(new Date(site?.policyAt ?? 0).getTime()).toBeGreaterThanOrEqual(before);
      const now = await draft();
      expect(now.savedAt).toBeNull();
      expect(now.live).toMatchObject({ publishedBy: 'Olive Owner' });
    });

    it('a detail is empty: it is refused and names what is missing', async () => {
      await save({ ...FILLED, details: { ...DETAILS, supportEmail: '', officer: ' ' } });

      const answer = await publish();

      expect(answer.status).toBe(400);
      expect(answer.body).toMatchObject({
        fields: [
          { field: 'details.supportEmail', message: 'Fill in the support email.' },
          { field: 'details.officer', message: 'Fill in the data protection officer.' },
        ],
      });
      expect(await live()).toBeNull();
    });

    it('nothing changed: there is nothing to put live', async () => {
      expect((await publish()).status).toBe(400);

      await save();
      await publish();
      await save();

      expect((await publish()).status).toBe(400);
      expect((await versions()).total).toBe(1);
    });

    it('only the home page changed: the policy and the terms keep their date', async () => {
      await save();
      await publish();
      const first = (await live())?.policyAt ?? '';

      await save(withTitle('Welcome home'));
      await publish();
      const second = await live();
      expect(second?.content.home.title).toBe('Welcome home');
      expect(second?.policyAt).toBe(first);

      await save({
        ...withTitle('Welcome home'),
        terms: [{ title: 'New', text: 'Rules.', isFact: false }],
      });
      await publish();
      const third = await live();
      expect(new Date(third?.policyAt ?? 0).getTime()).toBeGreaterThan(new Date(first).getTime());
    });

    it('earlier versions: each is listed, can be read, and stays as it went live', async () => {
      await save();
      await publish();
      await save(withTitle('Welcome home'));
      await publish();

      const list = await versions();
      expect(list.total).toBe(2);
      expect(list.items.map((item) => item.publishedBy)).toEqual(['Olive Owner', 'Olive Owner']);

      const oldest = list.items[1]?.id ?? 0;
      const old = await testApp.send('GET', `site/versions/${String(oldest)}`, { cookie: owner });
      expect(old.body).toMatchObject({ content: { home: { title: DEFAULT_SITE.home.title } } });
    });

    it('someone else: nobody but a Product Owner puts the pages live or reads a version', async () => {
      await save();
      await publish();
      await save(withTitle('Welcome home'));
      const admin = await as('Maria Lim', 'hoa_admin');

      expect((await publish(false, admin)).status).toBe(403);
      expect((await publish(false, null)).status).toBe(401);
      expect((await testApp.send('GET', 'site/versions', { cookie: admin })).status).toBe(403);
      expect((await testApp.send('GET', 'site/versions/1', { cookie: admin })).status).toBe(403);
      expect((await live())?.content.home.title).toBe(DEFAULT_SITE.home.title);
    });

    it('a draft is not a version: it cannot be read as one', async () => {
      await save();

      expect((await testApp.send('GET', 'site/versions/1', { cookie: owner })).status).toBe(404);
      expect((await testApp.send('GET', 'site/versions/99', { cookie: owner })).status).toBe(404);
    });
  });

  describe('telling people about a change', () => {
    it('an important change: each active member and admin has a new line in the bell', async () => {
      const told = [
        await as('Juan Cruz', 'hoa_member'),
        await as('Maria Lim', 'hoa_admin'),
        await estateAdmin('Elena Park'),
      ];

      expect((await changeAndPublish(true)).status).toBe(204);

      for (const cookie of told) {
        // One line, for the second version: the first one changed nothing for anyone.
        expect(await bell(cookie)).toEqual([
          expect.objectContaining({ kind: 'pages_changed', isNew: true }),
        ]);
      }
    });

    it('a typing mistake: nobody gets a line', async () => {
      const juan = await as('Juan Cruz', 'hoa_member');

      await changeAndPublish(false);

      expect(await bell(juan)).toEqual([]);
    });

    it("each person's own: clearing it clears it for nobody else", async () => {
      const juan = await as('Juan Cruz', 'hoa_member');
      const maria = await as('Maria Lim', 'hoa_admin');
      await changeAndPublish(true);

      const [line] = await bell(juan);
      await testApp.send('POST', 'notifications/seen', {
        cookie: juan,
        body: { upToId: line?.id },
      });

      expect(await bell(juan)).toMatchObject([{ isNew: false }]);
      expect(await bell(maria)).toMatchObject([{ isNew: true }]);
    });
  });
});
