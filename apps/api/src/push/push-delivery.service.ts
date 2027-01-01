import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  not,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { announcements } from '../announcements/announcements.schema.js';
import { forReader, isLocked, type Reader, showing, todayIn } from '../announcements/readers.js';
import { accounts, HOA_ROLES, hoas, memberships } from '../auth/auth.schema.js';
import { featureIsOn, hasFeature } from '../auth/hoa-features.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { pageOf } from '../auth/page-link.js';
import { gateEvents } from '../gate-pass/gate-pass.schema.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { notifications } from '../notifications/notifications.schema.js';
import { type PushAnswer, type PushMessage, PushSender, type PushTarget } from './push-sender.js';
import {
  FIRST_WORDS,
  keepSecondsOf,
  KINDS_OF_THE_MOMENT,
  type NewsFacts,
  type NewsKind,
  PUSH_RULES,
} from './push-text.js';
import { pushChoices, pushDevices, pushSends } from './push.schema.js';

const MINUTE_MS = 60 * 1000;
/** When a notification that did not reach every device is looked at again. The hourly job does that. */
const LATER_MS = 30 * MINUTE_MS;
/** News this old is not sent any more. The bell still has it. */
const GIVE_UP_AFTER_MS = 24 * 60 * MINUTE_MS;
/** A try with no answer after this long was left by a server that stopped, and is taken over. */
const LEFT_OPEN_MS = 10 * MINUTE_MS;
/** News of a gate this old would only confuse, such as after the server was down. */
const MOMENT_GIVE_UP_MS = 90 * MINUTE_MS;
/**
 * How many rows one look takes. Few, because each look takes the news of a
 * gate first, so that it never waits behind a post for a whole village.
 */
const BATCH = 40;
/** How many rows are sent at the same time. Few, so that requests keep their database connections. */
const AT_ONCE = 4;

interface DueRow {
  readonly id: number;
  readonly hoaId: number | null;
  readonly kind: NewsKind;
}

interface Claimed {
  readonly deviceId: number;
  readonly target: PushTarget;
}

/** What to send for one row, to which devices. */
interface Plan {
  readonly message: PushMessage;
  readonly devices: readonly Claimed[];
}

/**
 * Sends what was saved for a person's bell to their devices as well
 * (add-phone-notifications, Decisions 2 and 3). It reads rows of
 * `notifications` after the transaction that saved them, so a slow carrying
 * service never holds up a gate or a payment, and it checks each row again
 * just before it sends. It runs outside a request, so it names the HOA of each
 * row itself.
 */
@Injectable()
export class PushDeliveryService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly sender: PushSender,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  private sending: Promise<void> = Promise.resolve();
  private welcoming: Promise<unknown> = Promise.resolve();
  private isQueued = false;

  onModuleInit(): void {
    this.jobs.everyHour('phone_notifications', () => this.sendDue(new Date()));
  }

  /**
   * Looks for what is due without anyone waiting for it. Called when a request
   * that may have saved news is done. One look at a time, and at most one more
   * in line.
   */
  sendSoon(): void {
    if (this.isQueued) {
      return;
    }
    this.isQueued = true;
    this.sending = this.sending
      .then(() => {
        this.isQueued = false;
        return this.sendDue(new Date());
      })
      .catch((error: unknown) => {
        this.logger.error('push_not_sent', error);
      });
  }

  /** Done when everything that `sendSoon` and `welcomeSoon` started has been tried. */
  async whenSent(): Promise<void> {
    await this.sending;
    await this.welcoming;
  }

  /** Tells a device that was just turned on that it works. Once, and never again later. */
  welcomeSoon(deviceId: number, hoaName: string): void {
    // At once, and not behind a large post: the person is looking at their phone.
    const welcome = this.welcome(deviceId, hoaName).catch((error: unknown) => {
      this.logger.error('push_not_sent', error, { deviceId });
    });
    this.welcoming = Promise.all([this.welcoming, welcome]);
  }

  /** Sends everything that is due now. Safe to run twice at once, and to run late (API-14). */
  async sendDue(now: Date): Promise<void> {
    const seen = new Set<number>();
    for (;;) {
      const due = await this.findDue(now);
      const fresh = due.filter(({ id }) => !seen.has(id));
      for (const { id } of fresh) {
        seen.add(id);
      }
      for (let from = 0; from < fresh.length; from += AT_ONCE) {
        await Promise.all(fresh.slice(from, from + AT_ONCE).map((row) => this.sendRow(row, now)));
      }
      // A full batch may have more behind it. One with nothing new would only go in circles.
      if (due.length < BATCH || fresh.length === 0) {
        return;
      }
    }
  }

  private findDue(now: Date): Promise<DueRow[]> {
    return this.scope.runAcrossHoas(async (tx) => {
      // Nothing is ever sent for an estate, or where the feature is off. What happened there
      // is also not sent later, when the feature is turned on.
      await tx
        .update(notifications)
        .set({ pushAfter: null })
        .where(
          and(
            isNotNull(notifications.pushAfter),
            or(
              isNull(notifications.hoaId),
              not(featureIsOn(notifications.hoaId, 'phone_notifications')),
            ),
          ),
        );
      return tx
        .select({
          id: notifications.id,
          hoaId: notifications.hoaId,
          kind: sql<NewsKind>`${notifications.news} ->> 'kind'`,
        })
        .from(notifications)
        .where(isDue(now))
        .orderBy(
          desc(inArray(sql`${notifications.news} ->> 'kind'`, [...KINDS_OF_THE_MOMENT])),
          asc(notifications.pushAfter),
          asc(notifications.id),
        )
        .limit(BATCH);
    });
  }

  private async sendRow({ id, hoaId, kind }: DueRow, now: Date): Promise<void> {
    if (hoaId === null) {
      return;
    }
    try {
      const plan = await this.scope.run(hoaId, (data) => this.plan(data, id, now));
      if (plan === undefined) {
        return;
      }
      const answers = await Promise.all(
        plan.devices.map(async ({ deviceId, target }) => ({
          deviceId,
          answer: await this.sender.send(target, plan.message),
        })),
      );
      await this.scope.run(hoaId, (data) => this.record(data, id, answers, now));
    } catch (error) {
      this.logger.error('push_not_sent', error, { notificationId: id });
      // Looked at again by the hourly job, and not by every request until then. News of a gate is not.
      const pushAfter = PUSH_RULES[kind].isOfTheMoment ? null : new Date(now.getTime() + LATER_MS);
      await this.scope
        .run(hoaId, (data) =>
          data.tx
            .update(notifications)
            .set({ pushAfter })
            .where(
              data.owns(
                notifications,
                eq(notifications.id, id),
                isNotNull(notifications.pushAfter),
              ),
            ),
        )
        .catch(() => undefined);
    }
  }

  /**
   * Checks the row again, and takes the devices that this run will send to.
   * Nothing to send empties the row, so it is not looked at again.
   */
  private async plan(data: HoaData, id: number, now: Date): Promise<Plan | undefined> {
    const { tx } = data;
    const stop = async (why?: string): Promise<undefined> => {
      await tx
        .update(notifications)
        .set({ pushAfter: null })
        .where(data.owns(notifications, eq(notifications.id, id)));
      // Someone without a device is most people. There is nothing to say about them.
      if (why !== undefined) {
        this.logger.event('push_skipped', { notificationId: id, why });
      }
      return undefined;
    };
    const [row] = await tx
      .select({
        accountId: notifications.accountId,
        news: notifications.news,
        createdAt: notifications.createdAt,
        hoaName: hoas.name,
      })
      .from(notifications)
      .innerJoin(hoas, eq(hoas.id, notifications.hoaId))
      .where(data.owns(notifications, eq(notifications.id, id), isDue(now)))
      .for('update', { of: notifications });
    if (row === undefined) {
      // Another run emptied it, or moved it to later.
      return undefined;
    }
    const { accountId, news } = row;
    const rules = PUSH_RULES[news.kind];
    if ((await tx.$count(pushDevices, eq(pushDevices.accountId, accountId))) === 0) {
      return stop();
    }
    const age = now.getTime() - row.createdAt.getTime();
    if (age > (rules.isOfTheMoment ? MOMENT_GIVE_UP_MS : GIVE_UP_AFTER_MS)) {
      return stop('too_old');
    }
    if (!(await hasFeature(data, 'phone_notifications'))) {
      return stop('feature_off');
    }
    if (rules.feature !== null && !(await hasFeature(data, rules.feature))) {
      return stop('feature_of_news_off');
    }
    const [person] = await tx
      .select({ membershipId: memberships.id, role: memberships.role })
      .from(memberships)
      .innerJoin(accounts, eq(accounts.id, memberships.accountId))
      .where(
        data.owns(
          memberships,
          eq(memberships.accountId, accountId),
          eq(memberships.status, 'active'),
          not(isLocked(now)),
        ),
      );
    const role = HOA_ROLES.find((one) => one === person?.role);
    if (person === undefined || role === undefined) {
      return stop('person_gets_none');
    }
    if (rules.group !== null) {
      const isOff = await tx.$count(
        pushChoices,
        data.owns(
          pushChoices,
          eq(pushChoices.membershipId, person.membershipId),
          eq(pushChoices.groupOff, rules.group),
        ),
      );
      if (isOff > 0) {
        return stop('group_off');
      }
    }
    const facts = await this.factsOf(data, news, { role, membershipId: person.membershipId }, now);
    if (facts === undefined) {
      return stop('post_not_showing');
    }
    const devices = await this.claim(data, id, accountId, now);
    if (rules.isOfTheMoment) {
      // News of a gate is tried once, whatever comes of it.
      await tx
        .update(notifications)
        .set({ pushAfter: null })
        .where(data.owns(notifications, eq(notifications.id, id)));
    }
    const words = rules.words(news, facts, role);
    return {
      devices,
      message: {
        title: row.hoaName,
        ...words,
        path: pageOf(words.path, data.hoaId),
        // A person in two HOAs gets the news of both: one never takes the place of the other.
        tag: `${words.tag}-${String(data.hoaId)}`,
        keepSeconds: keepSecondsOf(news.kind),
        isUrgent: rules.isOfTheMoment,
      },
    };
  }

  /** The little a notification may say. Nothing for a post that the person may not see now. */
  private async factsOf(
    data: HoaData,
    news: (typeof notifications.$inferSelect)['news'],
    reader: Reader,
    now: Date,
  ): Promise<NewsFacts | undefined> {
    const none: NewsFacts = {
      gateName: null,
      passId: null,
      postTitle: null,
      postIsImportant: false,
    };
    if (news.kind === 'scans_paused') {
      return { ...none, gateName: news.gateName };
    }
    if ('passId' in news) {
      return { ...none, passId: news.passId };
    }
    if ('gateEventId' in news) {
      const [event] = await data.tx
        .select({ gateName: gateEvents.gateName, passId: gateEvents.passId })
        .from(gateEvents)
        .where(data.owns(gateEvents, eq(gateEvents.id, news.gateEventId)));
      return { ...none, gateName: event?.gateName ?? null, passId: event?.passId ?? null };
    }
    if (news.kind === 'announcement') {
      const [post] = await data.tx
        .select({ title: announcements.title, isImportant: announcements.isImportant })
        .from(announcements)
        .where(
          data.owns(
            announcements,
            eq(announcements.id, news.announcementId),
            showing(await todayIn(data, now)),
            forReader(reader),
          ),
        );
      return post === undefined
        ? undefined
        : { ...none, postTitle: post.title, postIsImportant: post.isImportant };
    }
    return none;
  }

  /**
   * The devices of the person that did not get this notification yet, each
   * with a row that says this run is sending to it. A second run at the same
   * moment cannot save that row, and leaves the device alone.
   */
  private async claim(
    data: HoaData,
    notificationId: number,
    accountId: number,
    now: Date,
  ): Promise<Claimed[]> {
    const { tx } = data;
    const devices = await tx
      .select({
        deviceId: pushDevices.id,
        address: pushDevices.address,
        p256dh: pushDevices.p256dh,
        auth: pushDevices.auth,
      })
      .from(pushDevices)
      .where(eq(pushDevices.accountId, accountId));
    if (devices.length === 0) {
      return [];
    }
    const ids = devices.map(({ deviceId }) => deviceId);
    const ofThis = and(
      eq(pushSends.notificationId, notificationId),
      inArray(pushSends.deviceId, ids),
    );
    const leftOpen = await tx
      .update(pushSends)
      .set({ startedAt: now })
      .where(
        data.owns(
          pushSends,
          ofThis,
          isNull(pushSends.ending),
          lt(pushSends.startedAt, new Date(now.getTime() - LEFT_OPEN_MS)),
        ),
      )
      .returning({ deviceId: pushSends.deviceId });
    const started = await tx
      .insert(pushSends)
      .values(
        ids.map((deviceId) => ({ hoaId: data.hoaId, notificationId, deviceId, startedAt: now })),
      )
      .onConflictDoNothing()
      .returning({ deviceId: pushSends.deviceId });
    const mine = new Set([...leftOpen, ...started].map(({ deviceId }) => deviceId));
    return devices
      .filter(({ deviceId }) => mine.has(deviceId))
      .map(({ deviceId, address, p256dh, auth }) => ({
        deviceId,
        target: { address, p256dh, auth },
      }));
  }

  /** Writes down what each carrying service answered, and whether the row is looked at again. */
  private async record(
    data: HoaData,
    notificationId: number,
    answers: readonly { readonly deviceId: number; readonly answer: PushAnswer }[],
    now: Date,
  ): Promise<void> {
    const { tx } = data;
    for (const { deviceId, answer } of answers) {
      const fields = { notificationId, deviceId, status: answer.status };
      const ofThis = data.owns(
        pushSends,
        eq(pushSends.notificationId, notificationId),
        eq(pushSends.deviceId, deviceId),
      );
      if (answer.outcome === 'taken') {
        await tx.update(pushSends).set({ ending: 'taken' }).where(ofThis);
        await tx.update(pushDevices).set({ lastUsedAt: now }).where(eq(pushDevices.id, deviceId));
        this.logger.event('push_sent', fields);
      } else if (answer.outcome === 'gone') {
        await tx.delete(pushDevices).where(eq(pushDevices.id, deviceId));
        this.logger.event('push_device_gone', fields);
      } else if (answer.outcome === 'later') {
        await tx.delete(pushSends).where(ofThis);
        this.logger.warn('push_later', fields);
      } else {
        await tx.update(pushSends).set({ ending: 'given_up' }).where(ofThis);
        this.logger.error('push_refused', undefined, fields);
      }
    }
    const [row] = await tx
      .select({ accountId: notifications.accountId, createdAt: notifications.createdAt })
      .from(notifications)
      .where(
        data.owns(
          notifications,
          eq(notifications.id, notificationId),
          isNotNull(notifications.pushAfter),
        ),
      );
    if (row === undefined) {
      // News of a gate, which was emptied before it was sent.
      return;
    }
    const devices = await tx.$count(pushDevices, eq(pushDevices.accountId, row.accountId));
    const ended = await tx.$count(
      pushSends,
      data.owns(
        pushSends,
        eq(pushSends.notificationId, notificationId),
        isNotNull(pushSends.ending),
      ),
    );
    const later = new Date(now.getTime() + LATER_MS);
    const isDone = ended >= devices || later.getTime() - row.createdAt.getTime() > GIVE_UP_AFTER_MS;
    await tx
      .update(notifications)
      .set({ pushAfter: isDone ? null : later })
      .where(data.owns(notifications, eq(notifications.id, notificationId)));
  }

  private async welcome(deviceId: number, hoaName: string): Promise<void> {
    const [device] = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({
          address: pushDevices.address,
          p256dh: pushDevices.p256dh,
          auth: pushDevices.auth,
        })
        .from(pushDevices)
        .where(eq(pushDevices.id, deviceId)),
    );
    if (device === undefined) {
      return;
    }
    const answer = await this.sender.send(device, {
      title: hoaName,
      ...FIRST_WORDS,
      keepSeconds: 60 * 60,
      isUrgent: false,
    });
    const fields = { deviceId, status: answer.status };
    if (answer.outcome === 'gone') {
      await this.scope.runAcrossHoas((tx) =>
        tx.delete(pushDevices).where(eq(pushDevices.id, deviceId)),
      );
      this.logger.event('push_device_gone', fields);
    } else if (answer.outcome === 'taken') {
      this.logger.event('push_sent', fields);
    } else {
      this.logger.warn('push_first_not_sent', fields);
    }
  }
}

/** A new row is due from the moment of its transaction, by the clock of the database, which may run a little ahead of ours. */
function isDue(now: Date): SQL {
  return sql`${notifications.pushAfter} <= greatest(${now}, now())`;
}

/** How many people of the HOA have a device on. For the Product Owner before turning the feature off: a count, no names. */
export async function peopleWithDevices(data: HoaData): Promise<number> {
  const [found] = await data.tx
    .select({ people: sql<number>`count(DISTINCT ${pushDevices.accountId})::int` })
    .from(pushDevices)
    .innerJoin(
      memberships,
      and(
        eq(memberships.accountId, pushDevices.accountId),
        data.owns(memberships, eq(memberships.status, 'active')),
      ),
    );
  return found?.people ?? 0;
}

/**
 * Nothing that waits for this HOA is sent later. For the transaction that
 * turns phone notifications on or off (Decision 14).
 */
export async function forgetWaiting(data: HoaData): Promise<void> {
  await data.tx
    .update(notifications)
    .set({ pushAfter: null })
    .where(data.owns(notifications, isNotNull(notifications.pushAfter)));
}
