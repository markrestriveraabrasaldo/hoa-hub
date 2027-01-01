import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  idOf,
  type Person,
  postFields,
  postView,
  problemsOf,
  turnAnnouncements,
} from '../../test/announcements.js';
import { type FormFields, formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { announcementPhotos, announcements } from './announcements.schema.js';

const testDatabase = openTestDatabase();
const HOUR = 60 * 60 * 1000;
const link = z.object({ url: z.string() });

const picture = (width = 800, height = 600) =>
  sharp({ create: { width, height, channels: 3, background: '#2f5d50' } });

const posts = () => testDatabase.across((tx) => tx.$count(announcements));

const known = async () =>
  (
    await testDatabase.across((tx) =>
      tx.select({ key: announcementPhotos.key }).from(announcementPhotos),
    )
  ).map(({ key }) => key);

/** The photo of a post: task 1.3 of add-announcements. */
describe('the photo of an announcement', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let maria: Person;
  let carlo: Person;
  let juan: Person;
  let rico: Person;
  let liza: Person;
  let jpeg: Buffer;

  beforeAll(async () => {
    testApp = await startTestApp();
    jpeg = await picture().jpeg().toBuffer();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    testApp.files.files.clear();
    testApp.files.comeBack();
    testApp.logged.length = 0;
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    const { hoaId } = greenfield;
    const [lotId = 0] = greenfield.lotIds;
    await turnAnnouncements(testDatabase, hoaId, true);
    await turnAnnouncements(testDatabase, riverside.hoaId, true);
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    carlo = await as({ name: 'Carlo Reyes', role: 'hoa_admin', hoaId });
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId });
    rico = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testApp.announcementEmailsTried();
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const send = (
    content: Uint8Array | undefined,
    more: FormFields = {},
    { cookie }: Person = maria,
    name = 'photo.jpg',
  ) =>
    testApp.send('POST', 'announcements', {
      cookie,
      body: formOf(
        postFields(more),
        content === undefined ? undefined : { content, name, field: 'photo' },
      ),
    });
  const edit = (id: number, photoChange: string, content?: Uint8Array) =>
    testApp.send('PATCH', `announcements/${String(id)}`, {
      cookie: maria.cookie,
      body: formOf(
        {
          title: 'Water interruption on Friday',
          text: 'Now from 10 AM to 2 PM.',
          endsOn: '',
          photoChange,
        },
        content === undefined ? undefined : { content, name: 'photo.jpg', field: 'photo' },
      ),
    });
  const photoOf = ({ cookie }: { cookie?: string }, id: number) =>
    testApp.send(
      'GET',
      `announcements/${String(id)}/photo`,
      cookie === undefined ? {} : { cookie },
    );
  /** What a reader who opens the link of the photo gets. */
  const loaded = async (by: Person, id: number) => {
    const { status, body } = await photoOf(by, id);
    expect(status).toBe(200);
    const content = testApp.files.open(link.parse(body).url);
    if (content === undefined) {
      throw new Error('The link of the photo opened nothing.');
    }
    return content;
  };
  const read = async ({ cookie }: Person, id: number) =>
    postView.parse((await testApp.send('GET', `announcements/${String(id)}`, { cookie })).body);
  const keys = () => [...testApp.files.files.keys()];

  it('Post with a photo', async () => {
    const id = idOf((await send(jpeg)).body);
    const png = idOf((await send(await picture().png().toBuffer(), {}, maria, 'photo.png')).body);

    expect((await read(juan, id)).hasPhoto).toBe(true);
    for (const reader of [juan, rico, carlo]) {
      expect((await sharp(await loaded(reader, id)).metadata()).format).toBe('jpeg');
    }
    expect((await sharp(await loaded(juan, png)).metadata()).format).toBe('jpeg');
    expect(testApp.files.files.size).toBe(2);
    // A post without one says so, and has nothing to load.
    const plain = idOf((await send(undefined)).body);
    expect((await read(juan, plain)).hasPhoto).toBe(false);
    expect((await photoOf(juan, plain)).status).toBe(404);
  });

  it('Photo with hidden details', async () => {
    const taken = await picture(3000, 2000)
      .withExif({
        IFD0: { Make: 'Sample Camera', DateTime: '2026:12:24 18:30:00' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '15/1 12/1 18/1' },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(taken).metadata()).exif).toBeDefined();

    const id = idOf((await send(taken)).body);

    const stored = await sharp(await loaded(juan, id)).metadata();
    expect(stored.width).toBe(1600);
    expect(stored.exif).toBeUndefined();
    expect(stored.xmp).toBeUndefined();
    expect(stored.iptc).toBeUndefined();
    const small = idOf((await send(jpeg)).body);
    expect((await sharp(await loaded(juan, small)).metadata()).width).toBe(800);
  });

  it('Photo that is too big', async () => {
    const big = Buffer.concat([jpeg, Buffer.alloc(10 * 1024 * 1024 + 1)]);

    const { status, body } = await send(big);

    expect(status).toBe(400);
    expect(JSON.stringify(body)).toContain('Use a file of at most 10 MB.');
    expect(await posts()).toBe(0);
    expect(keys()).toEqual([]);
    expect(await known()).toEqual([]);
  });

  it('File that is not a picture', async () => {
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
    const named = Buffer.from('This file only has the name of a picture.');
    const gif = await picture().gif().toBuffer();

    for (const [content, name] of [
      [pdf, 'notice.pdf'],
      [named, 'photo.jpg'],
      [gif, 'photo.png'],
    ] as const) {
      const { status, body } = await send(content, {}, maria, name);
      expect(status).toBe(400);
      expect(problemsOf(body)).toEqual([{ field: 'photo', message: 'Use a JPEG or PNG.' }]);
    }
    expect(await posts()).toBe(0);
    expect(keys()).toEqual([]);
    expect(await known()).toEqual([]);
  });

  it('Storage is down', async () => {
    testApp.files.goDown();

    const { status, body } = await send(jpeg);

    expect(status).toBe(503);
    expect(body).toMatchObject({ code: 'photo_not_saved' });
    expect(await posts()).toBe(0);
    expect(await known()).toEqual([]);
    // Without a photo, a post does not need the storage.
    expect((await send(undefined)).status).toBe(201);
  });

  it('Post fails after the photo was stored', async () => {
    const important = { important: 'true' };
    await send(undefined, important);
    await send(undefined, important);
    // While Maria's photo is being stored, Carlo posts the third Important post of the day.
    const save = testApp.files.save.bind(testApp.files);
    vi.spyOn(testApp.files, 'save').mockImplementationOnce(async (...file) => {
      await save(...file);
      expect(keys()).toHaveLength(1);
      expect((await send(undefined, important, carlo)).status).toBe(201);
    });

    const { status, body } = await send(jpeg, important);

    expect(status).toBe(409);
    expect(body).toMatchObject({ code: 'too_many_important' });
    expect(await posts()).toBe(3);
    expect(keys()).toEqual([]);
    expect(await known()).toEqual([]);
  });

  it('Post fails after the photo was stored, for a post that was sent twice', async () => {
    const fields = postFields();
    const twice = () =>
      testApp.send('POST', 'announcements', {
        cookie: maria.cookie,
        body: formOf(fields, { content: jpeg, name: 'photo.jpg', field: 'photo' }),
      });

    const answers = await Promise.all([twice(), twice()]);

    expect(idOf(answers[0].body)).toBe(idOf(answers[1].body));
    expect(await posts()).toBe(1);
    expect(keys()).toHaveLength(1);
    expect(await known()).toEqual(keys());
  });

  it('Photo that was left behind', async () => {
    const now = new Date();
    const id = idOf((await send(jpeg)).body);
    const [ofPost = ''] = keys();
    const leave = async (key: string, age: number) => {
      await testApp.files.save(key, jpeg, 'image/jpeg');
      await testDatabase.across((tx) =>
        tx
          .insert(announcementPhotos)
          .values({ hoaId: greenfield.hoaId, key, createdAt: new Date(now.getTime() - age) }),
      );
    };
    await leave('left-behind-yesterday', 25 * HOUR);
    await leave('left-behind-just-now', HOUR);
    // The photo of a post is never removed by the job, however old it is.
    await testDatabase.across((tx) =>
      tx.update(announcementPhotos).set({ createdAt: new Date(now.getTime() - 90 * 24 * HOUR) }),
    );
    await leave('left-behind-an-hour-ago', HOUR);

    await testApp.cleanUpAnnouncementPhotos(now);
    // Running it twice does no harm.
    await testApp.cleanUpAnnouncementPhotos(now);

    expect(keys().toSorted()).toEqual([ofPost, 'left-behind-an-hour-ago'].toSorted());
    expect((await known()).toSorted()).toEqual([ofPost, 'left-behind-an-hour-ago'].toSorted());
    expect(await loaded(juan, id)).toBeDefined();
    expect(testApp.hourlyJobs.has('announcement_photo_cleanup')).toBe(true);
  });

  it('Someone from another HOA asks for the photo', async () => {
    const everyone = idOf((await send(jpeg)).body);
    const residents = idOf((await send(jpeg, { audience: 'residents' })).body);

    expect((await photoOf(liza, everyone)).status).toBe(404);
    expect((await photoOf(liza, residents)).status).toBe(404);
    expect((await photoOf(rico, residents)).status).toBe(404);
    expect((await photoOf({}, everyone)).status).toBe(401);
    expect((await photoOf(rico, everyone)).status).toBe(200);
    // The answer is a link that works for a minute, never the place of the file.
    const { body } = await photoOf(juan, residents);
    expect(link.parse(body).url).toContain('expires=');
  });

  it('Photo replaced by an edit', async () => {
    const id = idOf((await send(jpeg)).body);
    const [before = ''] = keys();
    const wide = await picture(1200, 300).png().toBuffer();

    expect((await edit(id, 'keep')).status).toBe(204);
    expect(keys()).toEqual([before]);
    // "Replace" needs a file.
    expect((await edit(id, 'replace')).status).toBe(400);
    expect((await edit(id, 'replace', Buffer.from('not a picture'))).status).toBe(400);
    expect(keys()).toEqual([before]);

    expect((await edit(id, 'replace', wide)).status).toBe(204);

    expect(keys()).toHaveLength(1);
    expect(keys()).not.toContain(before);
    expect(await known()).toEqual(keys());
    expect((await sharp(await loaded(juan, id)).metadata()).width).toBe(1200);
    expect((await read(juan, id)).hasPhoto).toBe(true);
  });

  it('Photo replaced by an edit while the storage is down', async () => {
    const id = idOf((await send(jpeg)).body);
    const [before = ''] = keys();
    testApp.files.goDown();

    const { status } = await edit(id, 'replace', jpeg);
    testApp.files.comeBack();

    expect(status).toBe(503);
    expect(keys()).toEqual([before]);
    expect((await read(juan, id)).text).toBe(postFields().text);
  });

  it('Photo removed by an edit', async () => {
    const id = idOf((await send(jpeg)).body);

    expect((await edit(id, 'remove')).status).toBe(204);

    expect((await read(juan, id)).hasPhoto).toBe(false);
    expect((await photoOf(juan, id)).status).toBe(404);
    expect(keys()).toEqual([]);
    expect(await known()).toEqual([]);
  });

  it('Deleted post', async () => {
    const id = idOf((await send(jpeg)).body);
    const { body } = await photoOf(juan, id);

    const { status } = await testApp.send('DELETE', `announcements/${String(id)}`, maria);

    expect(status).toBe(204);
    expect((await photoOf(juan, id)).status).toBe(404);
    // Also a link that was given out before opens nothing now.
    expect(testApp.files.open(link.parse(body).url)).toBeUndefined();
    expect(keys()).toEqual([]);
    expect(await known()).toEqual([]);
  });

  it('keeps no content in the logs', async () => {
    await send(jpeg, { title: 'Pool closed on Monday' });
    testApp.files.goDown();
    await send(jpeg, { title: 'Pool closed on Monday' });

    const lines = testApp.logged.join('\n');
    expect(lines).toContain('announcement_posted');
    expect(lines).toContain('announcement_photo_not_saved');
    expect(lines).not.toContain('Pool closed');
    expect(lines).not.toContain('water');
  });
});
