import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createHoa, signedInAs, type TestHoa } from '../../test/hoas.js';
import { type Answer, startTestApp, type TestApp } from '../../test/test-app.js';
import { openTestDatabase } from '../../test/test-database.js';
import { accounts, auditEntries } from '../auth/auth.schema.js';
import { passes } from './gate-pass.schema.js';

interface Person {
  readonly accountId: number;
  readonly cookie: string;
}

const HOUR = 60 * 60 * 1000;

const testDatabase = openTestDatabase();

/** This long from now, as a clock in Manila shows it. */
const inManila = (fromNow: number): string =>
  new Date(Date.now() + fromNow + 8 * HOUR).toISOString().slice(0, 16);
const crew = (changes: object = {}) => ({
  visitorName: 'BuildRight crew',
  type: 'construction',
  note: 'Kitchen renovation',
  people: 4,
  plateNumber: 'NAB 5521',
  multiDay: false,
  startsAt: inManila(2 * HOUR),
  endsAt: inManila(7 * HOUR),
  ...changes,
});
const idOf = ({ body }: Answer): number => z.object({ id: z.number() }).parse(body).id;
const statusOf = async (passId: number) => {
  const [pass] = await testDatabase.across((tx) =>
    tx.select().from(passes).where(eq(passes.id, passId)),
  );
  return pass?.status;
};
/** Moves the start of a pass to a moment ago, while it still waits. */
const start = (passId: number) =>
  testDatabase.across((tx) =>
    tx
      .update(passes)
      .set({ startsAt: sql`now() - interval '1 second'` })
      .where(eq(passes.id, passId)),
  );
const trail = () =>
  testDatabase.across((tx) =>
    tx
      .select({
        hoaId: auditEntries.hoaId,
        actor: auditEntries.actorAccountId,
        action: auditEntries.action,
        targetType: auditEntries.targetType,
        targetId: auditEntries.targetId,
        details: auditEntries.details,
      })
      .from(auditEntries)
      .orderBy(asc(auditEntries.id)),
  );

/** The passes spec, "Approval for construction passes" and "Approval settings". */
describe('approving passes', () => {
  let testApp: TestApp;
  let greenfield: TestHoa;
  let lot14: number;
  let juan: Person;
  let maria: Person;
  let guard: Person;
  /** The admin of another HOA. */
  let liza: Person;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    await testDatabase.reset();
    greenfield = await createHoa(testDatabase, 'Greenfield Village', ['Lot 14']);
    const riverside = await createHoa(testDatabase, 'Riverside Homes', ['Lot 1']);
    [lot14 = 0] = greenfield.lotIds;
    const { hoaId } = greenfield;
    const as = (person: Parameters<typeof signedInAs>[2]): Promise<Person> =>
      signedInAs(testDatabase, testApp.auth, person);
    juan = await as({ name: 'Juan Cruz', role: 'hoa_member', hoaId, lotId: lot14 });
    maria = await as({ name: 'Maria Lim', role: 'hoa_admin', hoaId });
    guard = await as({ name: 'Rico Santos', role: 'security', hoaId });
    liza = await as({ name: 'Liza Tan', role: 'hoa_admin', hoaId: riverside.hoaId });
  });

  afterAll(async () => {
    await testApp.close();
    await testDatabase.close();
  });

  const get = (path: string, { cookie }: Person) => testApp.send('GET', path, { cookie });
  const send = (method: 'POST' | 'PUT', path: string, { cookie }: Person, body?: object) =>
    testApp.send(method, path, { cookie, ...(body === undefined ? {} : { body }) });
  const create = async (body: object = crew(), who = juan) =>
    idOf(await send('POST', `lots/${String(lot14)}/passes`, who, body));
  const approve = (passId: number, who = maria) =>
    send('POST', `passes/${String(passId)}/approve`, who);
  const reject = (passId: number, who = maria, reason = 'No permit yet') =>
    send('POST', `passes/${String(passId)}/reject`, who, { reason });

  const change = (needsApproval: readonly string[], who = maria) =>
    send('PUT', 'pass-settings', who, { needsApproval });

  describe('deciding', () => {
    it('lists what waits, the one that starts first at the top', async () => {
      await create(crew({ visitorName: 'Later', startsAt: inManila(4 * HOUR) }));
      await create();
      await create(crew({ type: 'guest' }));
      const late = await create();
      await start(late);

      expect((await get('pass-approvals', maria)).body).toMatchObject({
        total: 2,
        timeZone: 'Asia/Manila',
        items: [
          {
            visitorName: 'BuildRight crew',
            lot: { id: lot14, name: 'Lot 14' },
            createdBy: 'Juan Cruz',
            people: 4,
            plateNumber: 'NAB5521',
            note: 'Kitchen renovation',
          },
          { visitorName: 'Later' },
        ],
      });
      expect((await get('pass-approvals', liza)).body).toMatchObject({ total: 0, items: [] });
    });

    it('leaves out the name of someone whose details were erased', async () => {
      await create();
      await testDatabase.db
        .update(accounts)
        .set({ erasedAt: new Date() })
        .where(eq(accounts.id, juan.accountId));

      expect((await get('pass-approvals', maria)).body).toMatchObject({
        items: [{ createdBy: null }],
      });
    });

    it('makes an approved pass valid, and records who approved it, without the visitor', async () => {
      const passId = await create();

      expect((await approve(passId)).status).toBe(204);

      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        status: 'active',
        rejectionReason: null,
      });
      expect(await trail()).toEqual([
        {
          hoaId: greenfield.hoaId,
          actor: maria.accountId,
          action: 'pass_approved',
          targetType: 'lot',
          targetId: lot14,
          details: { passId, type: 'construction' },
        },
      ]);
    });

    it('ends a rejected pass, and tells the member why', async () => {
      const passId = await create();

      expect((await reject(passId)).status).toBe(204);

      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        status: 'rejected',
        rejectionReason: 'No permit yet',
        backupCode: null,
      });
      expect((await get('passes?group=history', juan)).body).toMatchObject({ total: 1 });
      expect(await trail()).toMatchObject([
        { action: 'pass_rejected', details: { passId, type: 'construction' } },
      ]);
    });

    it('asks for a reason', async () => {
      const passId = await create();

      expect(await reject(passId, maria, '  ')).toMatchObject({
        status: 400,
        body: { fields: [{ field: 'reason', message: 'Say why, so the member understands.' }] },
      });
      expect(await statusOf(passId)).toBe('waiting_approval');
    });

    it('can’t approve a pass that has started: it is not approved', async () => {
      const passId = await create();
      await start(passId);

      expect(await approve(passId)).toMatchObject({
        status: 409,
        body: { code: 'pass_not_waiting' },
      });
      expect((await get(`passes/${String(passId)}`, juan)).body).toMatchObject({
        status: 'not_approved',
      });
      expect(await trail()).toEqual([]);
    });

    it('counts only the first decision, also of two at once', async () => {
      const passId = await create();

      const answers = await Promise.all([approve(passId), reject(passId), approve(passId)]);

      expect(answers.map(({ status }) => status).toSorted((a, b) => a - b)).toEqual([
        204, 409, 409,
      ]);
      expect(await trail()).toHaveLength(1);
    });

    it('is not for a member, a guard or the admin of another HOA', async () => {
      const passId = await create();

      expect((await approve(passId, juan)).status).toBe(403);
      expect((await reject(passId, juan)).status).toBe(403);
      expect((await approve(passId, guard)).status).toBe(403);
      expect((await approve(passId, liza)).status).toBe(404);
      expect((await reject(passId, liza)).status).toBe(404);
      expect((await get('pass-approvals', juan)).status).toBe(403);
      expect((await get('pass-approvals', guard)).status).toBe(403);
      expect(await statusOf(passId)).toBe('waiting_approval');
    });
  });

  describe('the types that need approval', () => {
    it('is only construction at first', async () => {
      expect((await get('pass-settings', maria)).body).toEqual({
        needsApproval: ['construction', 'staff'],
      });
      expect(await statusOf(await create(crew({ type: 'service' })))).toBe('active');
    });

    it('lets new service passes wait once an admin asks for it, in this HOA only', async () => {
      const before = await create(crew({ type: 'service' }));

      expect((await change(['construction', 'service'])).status).toBe(204);

      expect(await statusOf(await create(crew({ type: 'service' })))).toBe('waiting_approval');
      expect(await statusOf(await create(crew({ type: 'guest' })))).toBe('active');
      expect(await statusOf(before)).toBe('active');
      expect((await get('pass-form', juan)).body).toMatchObject({
        needsApproval: ['service', 'construction', 'staff'],
      });
      expect((await get('pass-settings', liza)).body).toEqual({
        needsApproval: ['construction', 'staff'],
      });
    });

    it('records what changed, and nothing when nothing did', async () => {
      await change(['construction', 'service', 'guest']);
      await change(['construction', 'service', 'delivery']);
      await change(['delivery', 'construction', 'service']);

      expect(await trail()).toMatchObject([
        {
          hoaId: greenfield.hoaId,
          actor: maria.accountId,
          action: 'pass_approval_changed',
          targetType: 'hoa',
          details: { added: ['guest', 'service'], removed: [] },
        },
        { details: { added: ['delivery'], removed: ['guest'] } },
      ]);
    });

    it('can’t leave out construction', async () => {
      expect(await change(['service'])).toMatchObject({
        status: 400,
        body: { fields: [{ message: 'Construction passes always need approval.' }] },
      });
      expect((await get('pass-settings', maria)).body).toEqual({
        needsApproval: ['construction', 'staff'],
      });
    });

    it('is not for a member or a guard', async () => {
      expect((await change(['construction', 'guest'], juan)).status).toBe(403);
      expect((await change(['construction', 'guest'], guard)).status).toBe(403);
      expect((await get('pass-settings', juan)).status).toBe(403);
    });
  });
});
