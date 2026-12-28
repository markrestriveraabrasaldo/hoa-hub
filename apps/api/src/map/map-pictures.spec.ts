import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { formOf } from '../../test/forms.js';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { receiptPdf } from '../../test/receipts.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import type { PositionsShape } from './geometry.js';
import { mapFiles } from './map.schema.js';

const database = openTestDatabase();
let testApp: TestApp;

const DAY_MS = 24 * 60 * 60 * 1000;
const CORNERS: PositionsShape = {
  type: 'MultiPoint',
  coordinates: [
    [120.735, 15.206],
    [120.736, 15.206],
    [120.736, 15.205],
    [120.735, 15.205],
  ],
};
const PDF = receiptPdf({ amount: '1', reference: '2', date: '3' });

let greenfield: TestHoa;
let riverside: TestHoa;
let ana: { cookie: string };
let ben: { cookie: string };
let rosa: { cookie: string };

beforeAll(async () => {
  testApp = await startTestApp();
});

beforeEach(async () => {
  await database.reset();
  testApp.files.files.clear();
  testApp.files.comeBack();
  testApp.logged.length = 0;
  greenfield = await createHoa(database, 'Greenfield Village', ['Lot 1']);
  riverside = await createHoa(database, 'Riverside Homes', ['Lot 1']);
  const admin = (name: string, { hoaId }: TestHoa) =>
    signedInAs(database, testApp.auth, { name, role: 'hoa_admin', hoaId });
  ana = await admin('Ana Cruz', greenfield);
  ben = await admin('Ben Santos', greenfield);
  rosa = await admin('Rosa Diaz', riverside);
});

afterAll(async () => {
  await testApp.close();
  await database.close();
});

const editorOf = (hoa: TestHoa) => `hoas/${String(hoa.hoaId)}/map-editor`;
const openAs = async (who: { cookie: string }, hoa = greenfield) => {
  const { body } = await testApp.send('POST', editorOf(hoa), { cookie: who.cookie });
  return z
    .object({
      revision: z.string(),
      shapes: z.object({ plan: z.unknown(), places: z.array(z.unknown()) }),
    })
    .parse(body);
};
const add = (
  who: { cookie: string },
  kind: 'plan' | 'photo',
  content: Uint8Array | undefined,
  hoa = greenfield,
) =>
  testApp.send('POST', `${editorOf(hoa)}/${kind}s`, {
    cookie: who.cookie,
    body: formOf(
      {},
      content === undefined ? undefined : { content, field: kind, name: 'plan.png' },
    ),
  });
const save = async (who: { cookie: string }, changes: object, hoa = greenfield) => {
  const { revision } = await openAs(who, hoa);
  return testApp.send('PATCH', editorOf(hoa), {
    cookie: who.cookie,
    body: {
      saveId: randomUUID(),
      basedOn: revision,
      lots: [],
      places: [],
      roads: [],
      removed: [],
      ...changes,
    },
  });
};
const linkTo = (who: { cookie: string }, key: string, hoa = greenfield) =>
  testApp.send('GET', `${editorOf(hoa)}/files/${key}`, { cookie: who.cookie });

const stored = z.object({ fileKey: z.uuid(), width: z.number(), height: z.number() });
const keyOf = ({ body }: Answer) => stored.parse(body).fileKey;
const planWith = (fileKey: string) => ({ plan: { fileKey, corners: CORNERS, opacityPercent: 60 } });
const poolWith = (photoKey: string | null, key: string = randomUUID()) => ({
  places: [
    {
      key,
      type: 'pool',
      name: 'Pool',
      openingHours: null,
      note: null,
      isMainGate: false,
      photoKey,
      shape: { type: 'Point', coordinates: [120.735, 15.205] },
    },
  ],
});

const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c04020' } });
const refusal = ({ status, body }: Answer) => [
  status,
  z.object({ fields: z.array(z.object({ field: z.string(), message: z.string() })) }).parse(body)
    .fields[0],
];

describe('the plan image', () => {
  it('takes a JPG, a PNG and the first page of a PDF, as a picture a phone can show', async () => {
    await openAs(ana);

    const jpg = await add(ana, 'plan', await picture(5000, 2500).jpeg().toBuffer());
    const png = await add(ana, 'plan', await picture(600, 300).png().toBuffer());
    const pdf = await add(ana, 'plan', PDF);

    expect(stored.parse(jpg.body)).toMatchObject({ width: 4096, height: 2048 });
    expect(stored.parse(png.body)).toMatchObject({ width: 600, height: 300 });
    expect(stored.parse(pdf.body).height).toBe(4096);
    for (const answer of [jpg, png, pdf]) {
      expect(testApp.files.files.get(keyOf(answer))?.type).toBe('image/jpeg');
    }
    // In color, because plans often use it. The corner of this page is blue.
    const [red = 0, , blue = 0] = await sharp(testApp.files.files.get(keyOf(pdf))?.content)
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .raw()
      .toBuffer();
    expect(blue).toBeGreaterThan(red + 50);
  });

  it('keeps nothing of where a photo was taken', async () => {
    await openAs(ana);
    const tagged = await picture(300, 200)
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '15/1 12/1 18/1' } })
      .toBuffer();
    expect((await sharp(tagged).metadata()).exif).toBeDefined();

    const key = keyOf(await add(ana, 'plan', tagged));

    expect((await sharp(testApp.files.files.get(key)?.content).metadata()).exif).toBeUndefined();
  });

  it('goes on the draft with a save, moves, and comes off', async () => {
    await openAs(ana);
    const key = keyOf(await add(ana, 'plan', await picture(600, 300).png().toBuffer()));
    expect((await openAs(ana)).shapes.plan).toBeNull();

    await save(ana, planWith(key));
    expect((await openAs(ana)).shapes).toMatchObject(planWith(key));

    const moved = {
      type: 'MultiPoint',
      coordinates: CORNERS.coordinates.map(([longitude, latitude]) => [longitude + 1, latitude]),
    };
    await save(ana, { plan: { fileKey: key, corners: moved, opacityPercent: 30 } });
    // A save that says nothing about the plan leaves it alone.
    await save(ana, {});
    expect((await openAs(ana)).shapes.plan).toEqual({
      fileKey: key,
      corners: moved,
      opacityPercent: 30,
    });

    await save(ana, { plan: null });
    expect((await openAs(ana)).shapes.plan).toBeNull();
  });

  it('refuses other files whatever they are named, broken ones, none, and more than 20 MB', async () => {
    await openAs(ana);
    const png = await picture(600, 300).png().toBuffer();
    const wrongType = [400, { field: 'plan', message: 'Add a JPG, a PNG or a PDF.' }];

    for (const content of [
      new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      await picture(60, 30).webp().toBuffer(),
    ]) {
      expect(refusal(await add(ana, 'plan', content))).toEqual(wrongType);
    }
    expect(refusal(await add(ana, 'plan', png.subarray(0, 100)))).toEqual([
      400,
      { field: 'plan', message: 'This picture can’t be opened. Try another one.' },
    ]);
    expect(refusal(await add(ana, 'plan', Buffer.from('%PDF-1.7 and nothing more')))).toMatchObject(
      [400, { field: 'plan' }],
    );
    expect(refusal(await add(ana, 'plan', undefined))).toMatchObject([400, { field: 'plan' }]);
    expect(refusal(await add(ana, 'plan', new Uint8Array(20 * 1024 * 1024 + 1)))).toEqual([
      400,
      { field: 'plan', message: 'Use a file of at most 20 MB.' },
    ]);
    expect(testApp.files.files.size).toBe(0);
    expect((await openAs(ana)).shapes.plan).toBeNull();
  });

  it('leaves the draft as it was when the storage is down, and works the next time', async () => {
    const { revision } = await openAs(ana);
    const png = await picture(600, 300).png().toBuffer();

    testApp.files.goDown();
    const failed = await add(ana, 'plan', png);

    expect(failed).toMatchObject({ status: 503, body: { code: 'picture_not_saved' } });
    expect(await openAs(ana)).toMatchObject({ revision, shapes: { plan: null } });
    testApp.files.comeBack();
    expect((await add(ana, 'plan', png)).status).toBe(201);
  });
});

describe('the photo of a place', () => {
  it('is a JPG or a PNG of at most 5 MB', async () => {
    await openAs(ana);
    const key = keyOf(await add(ana, 'photo', await picture(3000, 4000).jpeg().toBuffer()));
    await save(ana, poolWith(key));

    expect(await sharp(testApp.files.files.get(key)?.content).metadata()).toMatchObject({
      width: 1200,
      height: 1600,
    });
    expect((await openAs(ana)).shapes.places).toMatchObject([{ name: 'Pool', photoKey: key }]);
    expect(refusal(await add(ana, 'photo', PDF))).toEqual([
      400,
      { field: 'photo', message: 'Add a JPG or a PNG.' },
    ]);
    expect(refusal(await add(ana, 'photo', new Uint8Array(5 * 1024 * 1024 + 1)))).toEqual([
      400,
      { field: 'photo', message: 'Use a file of at most 5 MB.' },
    ]);
  });
});

describe('who gets to a picture', () => {
  it('is only added by the one who is editing', async () => {
    await openAs(ana);
    const png = await picture(60, 30).png().toBuffer();

    expect(await add(ben, 'plan', png)).toMatchObject({
      status: 409,
      body: { code: 'not_editing' },
    });
    expect((await add(rosa, 'plan', png)).status).toBe(404);
    expect(testApp.files.files.size).toBe(0);
  });

  it('opens by a short link, for editors of that HOA alone', async () => {
    await openAs(ana);
    const key = keyOf(await add(ana, 'plan', await picture(60, 30).png().toBuffer()));
    const { hoaId } = greenfield;
    const guard = await signedInAs(database, testApp.auth, {
      name: 'Jose Ramos',
      role: 'security',
      hoaId,
    });

    const { url } = z.object({ url: z.string() }).parse((await linkTo(ben, key)).body);

    expect(testApp.files.open(url)).toBeDefined();
    expect((await linkTo(rosa, key)).status).toBe(404);
    expect((await linkTo(rosa, key, riverside)).status).toBe(404);
    expect((await linkTo(guard, key)).status).toBe(403);
    expect((await linkTo(ana, randomUUID())).status).toBe(404);
    expect(testApp.logged.join('\n')).not.toContain(key);
  });

  it('cannot go on the map of another HOA, or in the place of the other kind', async () => {
    await openAs(ana);
    const plan = keyOf(await add(ana, 'plan', await picture(60, 30).png().toBuffer()));

    const answers = [
      await save(rosa, planWith(plan), riverside),
      await save(rosa, poolWith(plan), riverside),
      await save(ana, poolWith(plan)),
      await save(ana, planWith(randomUUID())),
    ];

    for (const answer of answers) {
      expect(answer).toMatchObject({ status: 409, body: { code: 'picture_gone' } });
    }
  });
});

describe('the cleanup', () => {
  const NOW = Date.now();
  const cleanUpAfter = (days: number) => testApp.cleanUpMapPictures(new Date(NOW + days * DAY_MS));

  it('deletes a picture that no map has shown for 8 days, and keeps the others', async () => {
    await openAs(ana);
    const png = await picture(60, 30).png().toBuffer();
    const [plan, photo, never] = [
      keyOf(await add(ana, 'plan', png)),
      keyOf(await add(ana, 'photo', png)),
      keyOf(await add(ana, 'plan', png)),
    ];
    const pool = randomUUID();
    await save(ana, { ...planWith(plan), ...poolWith(photo, pool) });

    await cleanUpAfter(9);
    expect([...testApp.files.files.keys()]).toEqual([plan, photo]);

    // Both come off after they were shown for long, so their 8 days start now.
    await save(ana, { plan: null, ...poolWith(null, pool) });
    await cleanUpAfter(20);
    await cleanUpAfter(27);
    expect(testApp.files.files.has(never)).toBe(false);
    expect(testApp.files.files.size).toBe(2);

    // One of them is used again just in time.
    await save(ana, planWith(plan));
    await cleanUpAfter(29);
    expect([...testApp.files.files.keys()]).toEqual([plan]);
    expect(await database.across((tx) => tx.$count(mapFiles))).toBe(1);
  });

  it('tries again when the storage is down, and nobody can use the picture meanwhile', async () => {
    await openAs(ana);
    const key = keyOf(await add(ana, 'plan', await picture(60, 30).png().toBuffer()));

    testApp.files.goDown();
    await cleanUpAfter(9);
    testApp.files.comeBack();

    expect((await save(ana, planWith(key))).status).toBe(409);
    expect((await linkTo(ana, key)).status).toBe(404);
    await cleanUpAfter(9.1);
    expect(testApp.files.files.size).toBe(0);
    const rows = await database.across((tx) =>
      tx.select({ id: mapFiles.id }).from(mapFiles).where(eq(mapFiles.key, key)),
    );
    expect(rows).toEqual([]);
  });
});
