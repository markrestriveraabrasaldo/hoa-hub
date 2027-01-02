import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, desc, eq, gte, lt, lte, notExists, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Page } from '../auth/auth-input.js';
import { accounts, auditEntries, type HoaRole, hoas, memberships } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { RemovalSteps } from '../auth/removal-steps.js';
import { nameUnlessErased } from '../auth/erased.js';
import { ForbiddenError, InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { FileStorage, newFileKey } from '../files/file-storage.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { notifications } from '../notifications/notifications.schema.js';
import { billingBasics } from '../payments/dues-settings.service.js';
import { type Day, dayIn } from '../payments/hoa-calendar.js';
import { ANNOUNCEMENT_AUDIT_ACTIONS, recordAnnouncementEvent } from './announcement-audit.js';
import {
  IMPORTANT_POSTS_A_DAY,
  PhotoNotSavedError,
  TooManyImportantError,
} from './announcement-errors.js';
import { AnnouncementMailerService, emailAfter } from './announcement-mailer.service.js';
import { readPhoto } from './announcement-photo.js';
import {
  type Audience,
  AUDIENCES,
  announcementPhotos,
  announcementPlaces,
  announcements,
  announcementViews,
  TEXT_LENGTH,
  TITLE_LENGTH,
} from './announcements.schema.js';
import {
  checkPlaces,
  type Place,
  placeChoices,
  type PlaceChoices,
  placeNames,
  placesSchema,
  SMALL_GROUP,
} from './places.js';
import {
  ended,
  isLocked,
  isReaderOf,
  isReaderOfPost,
  isResidentOfPost,
  readableBy,
  type Reader,
  showing,
  todayIn,
} from './readers.js';

/** The list loads this many at a time (proposal, "Edge cases"). */
export const POSTS_A_PAGE = 10;
/** A photo that no post points to is kept this long, for a post that is still being saved. */
const LEFT_BEHIND_AFTER_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;

const titleSchema = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(TITLE_LENGTH, `Use at most ${String(TITLE_LENGTH)} characters.`);
const textSchema = z
  .string()
  .trim()
  .min(1, 'Enter the text.')
  .max(TEXT_LENGTH, 'Use at most 2,000 characters.');
/** A form sends an empty field for no end date. */
const endsOnSchema = z
  .union([z.literal(''), z.iso.date('Choose a day.')])
  .default('')
  .transform((day) => (day === '' ? null : day));

/** A new post, as the form sends it. Who sees it and Important are only ever set here. */
export const postSchema = z
  .strictObject({
    title: titleSchema,
    text: textSchema,
    audience: z.enum(AUDIENCES, 'Choose who sees it.'),
    // These two are only for the audience `places`.
    places: placesSchema.optional(),
    guardsSee: z
      .enum(['true', 'false'], 'Say whether guards see it.')
      .transform((yes) => yes === 'true')
      .optional(),
    important: z
      .enum(['true', 'false'], 'Say whether it is Important.')
      .transform((yes) => yes === 'true'),
    endsOn: endsOnSchema,
    requestKey: z.uuid(),
  })
  .superRefine(({ audience, places, guardsSee }, context) => {
    const refuse = (path: string, message: string) => {
      context.addIssue({ code: 'custom', path: [path], message });
    };
    if (audience === 'places') {
      if (places === undefined || places.length === 0) {
        refuse('places', 'Choose at least one phase or block.');
      }
      return;
    }
    // So a post never says one thing and does another.
    if (places !== undefined) {
      refuse('places', 'Only a post for some phases or blocks has these.');
    }
    if (guardsSee !== undefined) {
      refuse('guardsSee', 'Only a post for some phases or blocks has this choice.');
    }
  });
export type PostInput = z.infer<typeof postSchema>;

/** An edit. It is strict, so one that names who sees the post or Important is refused. */
export const editSchema = z.strictObject({
  title: titleSchema,
  text: textSchema,
  endsOn: endsOnSchema,
  // What happens to the photo. A new file comes in the field `photo`.
  photoChange: z.enum(['keep', 'remove', 'replace']).default('keep'),
});
export type EditInput = z.infer<typeof editSchema>;

export const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  part: z.enum(['showing', 'ended']).default('showing'),
  search: z.string().trim().max(100).default(''),
});
export type ListInput = z.infer<typeof listSchema>;

/** Matches a post whose title and text together hold every word of the search. */
function holdsWords(search: string): SQL | undefined {
  const words = search.split(/\s+/).filter((word) => word !== '');
  const written = sql`lower(${announcements.title} || ' ' || ${announcements.body})`;
  return and(...words.map((word) => sql`position(lower(${word}) in ${written}) > 0`));
}

/** A post as everyone who may see it gets it. It never says who has seen it. */
export interface PostView {
  readonly id: number;
  readonly title: string;
  readonly text: string;
  readonly hasPhoto: boolean;
  readonly isPinned: boolean;
  readonly isImportant: boolean;
  /** The day it went out, and the day of its last edit, where the HOA is. */
  readonly postedOn: Day;
  readonly editedOn: Day | null;
  readonly endsOn: Day | null;
  /** The person has not had it on their screen yet, and it went out after they joined. */
  readonly isNew: boolean;
  /** What the phases and blocks it is for are called. Empty for a post for everyone or for residents. */
  readonly places: readonly string[];
  /** Only for HOA Admins. */
  readonly admin?: AdminFacts;
}

/** What only the admins of the HOA see of a post. A count, never names of readers. */
export interface AdminFacts {
  readonly audience: Audience;
  /** Whether guards see it. */
  readonly guardsSee: boolean;
  readonly hasEnded: boolean;
  /** Its end date is before today. Such a post needs a new date before it can show again. */
  readonly endDatePassed: boolean;
  /** The day an admin ended it by hand. */
  readonly endedOn: Day | null;
  /** Empty when the admin's details were erased. */
  readonly postedBy: string | null;
  /**
   * How many of the people who may see it today have seen it. Empty for a post
   * to so few residents that a count would say who has read it.
   */
  readonly seenBy: { readonly seen: number; readonly readers: number } | null;
}

export interface PostList extends Page<PostView> {
  /** Today where the HOA is, for the form's end date. */
  readonly today: Day;
}

/** What the form for a new post says before anything is sent. Counts only. */
export interface NewPostFacts {
  readonly today: Day;
  /** How many people each choice of "Who sees it" reaches now. */
  readonly readers: Readonly<Record<'everyone' | 'residents', number>>;
  /** How many more posts of today can be Important. */
  readonly importantLeft: number;
}

/** Announcements of an HOA: writing, reading and changing them (add-announcements). */
@Injectable()
export class AnnouncementsService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly files: FileStorage,
    private readonly mailer: AnnouncementMailerService,
    private readonly jobs: ScheduledJobs,
    private readonly removalSteps: RemovalSteps,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('announcement_photo_cleanup', () => this.cleanUpPhotos(new Date()));
    // What the server knew about which posts a person had seen goes with them (Decision 1).
    this.removalSteps.add(async (data, { accountId }) => {
      await data.tx
        .delete(announcementViews)
        .where(data.owns(announcementViews, eq(announcementViews.accountId, accountId)));
    });
  }

  /** Saves a post and tells everyone who may see it. Sent twice with one request key, it is saved once. */
  async post(
    caller: Caller,
    input: PostInput,
    upload: Uint8Array | undefined,
    now = new Date(),
  ): Promise<{ id: number }> {
    const hoaId = adminHoaOf(caller);
    // Before the photo is stored, so that a post that will be refused stores nothing.
    const sentBefore = await this.scope.runFor(caller, async (data) => {
      const saved = await findByRequestKey(data, caller, input.requestKey);
      if (saved === undefined) {
        const today = await todayIn(data, now);
        checkEndDate(input.endsOn, today);
        await checkPlaces(data, input.places ?? []);
        if (input.important) {
          await checkImportantLimit(data, today);
        }
      }
      return saved;
    });
    if (sentBefore !== undefined) {
      return { id: sentBefore };
    }
    const photoKey = upload === undefined ? null : await this.storePhoto(hoaId, upload);
    let saved: SavedPost;
    try {
      saved = await this.scope.runFor(caller, (data) =>
        savePost(data, caller, input, photoKey, now),
      );
    } catch (error) {
      if (photoKey !== null) {
        await this.dropPhoto(hoaId, photoKey);
      }
      throw error;
    }
    if (saved.isRepeat) {
      if (photoKey !== null) {
        await this.dropPhoto(hoaId, photoKey);
      }
      return { id: saved.id };
    }
    this.logger.event('announcement_posted', {
      hoaId,
      announcementId: saved.id,
      accountId: caller.accountId,
    });
    this.mailer.sendSoon(hoaId, saved.emailIds);
    return { id: saved.id };
  }

  /** For the form of a new post: how many people it reaches, and how many Important posts are left today. */
  aboutNew(caller: Caller, now = new Date()): Promise<NewPostFacts> {
    adminHoaOf(caller);
    return this.scope.runFor(caller, async (data) => {
      const today = await todayIn(data, now);
      const readersOf = (audience: 'everyone' | 'residents') =>
        data.tx.$count(memberships, isReaderOf(data, audience));
      return {
        today,
        readers: { everyone: await readersOf('everyone'), residents: await readersOf('residents') },
        importantLeft: Math.max(0, IMPORTANT_POSTS_A_DAY - (await importantPostsOf(data, today))),
      };
    });
  }

  /** The phases and blocks that a new post can go to, with how many residents each has. */
  places(caller: Caller): Promise<PlaceChoices> {
    adminHoaOf(caller);
    return this.scope.runFor(caller, placeChoices);
  }

  /** One page of posts, the pinned one first and then the newest. What is on it counts as seen by the caller. */
  list(caller: Caller, { page, part, search }: ListInput, now = new Date()): Promise<PostList> {
    const reader = readerOf(caller);
    const { role } = reader;
    if (part === 'ended' && role !== 'hoa_admin') {
      return Promise.reject(new ForbiddenError());
    }
    return this.scope.runFor(caller, async (data) => {
      const today = await todayIn(data, now);
      const which = data.owns(
        announcements,
        role === 'hoa_admin'
          ? part === 'ended'
            ? ended(today)
            : showing(today)
          : readableBy(reader, today),
        holdsWords(search),
      );
      const items = await readPosts(data, caller, which, today, {
        limit: POSTS_A_PAGE,
        offset: (page - 1) * POSTS_A_PAGE,
      });
      await markSeen(
        data,
        caller,
        items.map(({ id }) => id),
      );
      return { items, total: await data.tx.$count(announcements, which), today };
    });
  }

  /** One post, by its address. Someone who may not see it gets the same answer as for none. */
  one(caller: Caller, id: number, now = new Date()): Promise<PostView> {
    const reader = readerOf(caller);
    return this.scope.runFor(caller, async (data) => {
      const today = await todayIn(data, now);
      const [post] = await readPosts(
        data,
        caller,
        data.owns(announcements, eq(announcements.id, id), readableBy(reader, today)),
        today,
        { limit: 1, offset: 0 },
      );
      if (post === undefined) {
        throw new NotFoundError();
      }
      await markSeen(data, caller, [id]);
      return post;
    });
  }

  /** How many posts the caller has not seen yet, for the number on their tab. */
  countNew(caller: Caller, now = new Date()): Promise<number> {
    const reader = readerOf(caller);
    return this.scope.runFor(caller, async (data) => {
      const today = await todayIn(data, now);
      return data.tx.$count(
        announcements,
        data.owns(announcements, readableBy(reader, today), isNewTo(data, caller)),
      );
    });
  }

  /** A link that opens the photo for a minute, for those who may see the post. */
  async photoLink(caller: Caller, id: number, now = new Date()): Promise<{ url: string }> {
    const reader = readerOf(caller);
    const key = await this.scope.runFor(caller, async (data) => {
      const today = await todayIn(data, now);
      const [post] = await data.tx
        .select({ photoKey: announcements.photoKey })
        .from(announcements)
        .where(data.owns(announcements, eq(announcements.id, id), readableBy(reader, today)));
      return post?.photoKey ?? undefined;
    });
    if (key === undefined) {
      throw new NotFoundError();
    }
    return { url: await this.files.linkTo(key) };
  }

  /**
   * Changes the title, the text, the photo and the end date. Who sees the post
   * and Important stay as they were, and nobody is told or emailed again.
   */
  async edit(
    caller: Caller,
    id: number,
    input: EditInput,
    upload: Uint8Array | undefined,
    now = new Date(),
  ): Promise<void> {
    const hoaId = adminHoaOf(caller);
    if (input.photoChange === 'replace' && upload === undefined) {
      throw new InvalidInputError([{ field: 'photo', message: 'Pick a photo.' }]);
    }
    await this.scope.runFor(caller, async (data) => {
      const post = await data.get(announcements, id);
      checkEndDate(input.endsOn, await todayIn(data, now), post.endsOn);
    });
    const newKey =
      input.photoChange === 'replace' && upload !== undefined
        ? await this.storePhoto(hoaId, upload)
        : null;
    let oldKey: string | null;
    try {
      oldKey = await this.scope.runFor(caller, async (data) => {
        // Two admins who save at once wait here for each other. The last one counts.
        const [post] = await data.tx
          .select({ endsOn: announcements.endsOn, photoKey: announcements.photoKey })
          .from(announcements)
          .where(data.owns(announcements, eq(announcements.id, id)))
          .for('update');
        if (post === undefined) {
          throw new NotFoundError();
        }
        const today = await todayIn(data, now);
        checkEndDate(input.endsOn, today, post.endsOn);
        const showsAgain = input.endsOn === null || input.endsOn >= today;
        await data.tx
          .update(announcements)
          .set({
            title: input.title,
            body: input.text,
            endsOn: input.endsOn,
            editedAt: now,
            ...(input.photoChange === 'keep' ? {} : { photoKey: newKey }),
            // An end date of today or later, or none, shows an ended post again (Decision 8).
            ...(showsAgain ? { endedAt: null } : {}),
          })
          .where(data.owns(announcements, eq(announcements.id, id)));
        await recordAnnouncementEvent(data, caller, ANNOUNCEMENT_AUDIT_ACTIONS.edited, id);
        return input.photoChange === 'keep' ? null : post.photoKey;
      });
    } catch (error) {
      if (newKey !== null) {
        await this.dropPhoto(hoaId, newKey);
      }
      throw error;
    }
    if (oldKey !== null) {
      await this.dropPhoto(hoaId, oldKey);
    }
    this.logger.event('announcement_edited', {
      hoaId,
      announcementId: id,
      accountId: caller.accountId,
    });
  }

  /** Puts a post on top, in place of the one that was there, or takes it down. */
  async pin(caller: Caller, id: number, isPinned: boolean): Promise<void> {
    adminHoaOf(caller);
    await this.scope.runFor(caller, async (data) => {
      // Two admins who pin at once wait here for each other, so one post ends up pinned (Decision 4).
      await data.tx.select({ id: hoas.id }).from(hoas).where(eq(hoas.id, data.hoaId)).for('update');
      const post = await data.get(announcements, id);
      if (post.isPinned === isPinned) {
        return;
      }
      if (isPinned) {
        await data.tx
          .update(announcements)
          .set({ isPinned: false })
          .where(data.owns(announcements, eq(announcements.isPinned, true)));
      }
      await data.tx
        .update(announcements)
        .set({ isPinned })
        .where(data.owns(announcements, eq(announcements.id, id)));
      await recordAnnouncementEvent(
        data,
        caller,
        isPinned ? ANNOUNCEMENT_AUDIT_ACTIONS.pinned : ANNOUNCEMENT_AUDIT_ACTIONS.unpinned,
        id,
      );
    });
  }

  /** Ends a post now. Members and guards no longer see it, and admins find it under Ended. */
  async end(caller: Caller, id: number, now = new Date()): Promise<void> {
    adminHoaOf(caller);
    await this.scope.runFor(caller, async (data) => {
      const today = await todayIn(data, now);
      const ending = await data.tx
        .update(announcements)
        .set({ endedAt: now })
        .where(data.owns(announcements, eq(announcements.id, id), showing(today)))
        .returning({ id: announcements.id });
      if (ending.length === 0) {
        // Another HOA's post, or none. One that has ended already stays as it is.
        await data.get(announcements, id);
        return;
      }
      await recordAnnouncementEvent(data, caller, ANNOUNCEMENT_AUDIT_ACTIONS.ended, id);
    });
  }

  /** Shows a post again that an admin ended by hand. One whose end date has passed needs a new date first. */
  async showAgain(caller: Caller, id: number, now = new Date()): Promise<void> {
    adminHoaOf(caller);
    await this.scope.runFor(caller, async (data) => {
      const post = await data.get(announcements, id);
      if (post.endsOn !== null && post.endsOn < (await todayIn(data, now))) {
        throw new InvalidInputError([
          {
            field: 'endsOn',
            message: 'Its end date has passed. Edit it, and choose today or later, or no end date.',
          },
        ]);
      }
      if (post.endedAt === null) {
        return;
      }
      await data.tx
        .update(announcements)
        .set({ endedAt: null })
        .where(data.owns(announcements, eq(announcements.id, id)));
      await recordAnnouncementEvent(data, caller, ANNOUNCEMENT_AUDIT_ACTIONS.shownAgain, id);
    });
  }

  /** Deletes a post for everyone, with its photo, its news in the bell, its waiting emails and who has seen it. */
  async remove(caller: Caller, id: number): Promise<void> {
    const hoaId = adminHoaOf(caller);
    const photoKey = await this.scope.runFor(caller, async (data) => {
      const post = await data.get(announcements, id);
      await data.tx.delete(notifications).where(data.owns(notifications, isNewsOf(id)));
      // The views go with it: the table deletes them.
      await data.tx.delete(announcements).where(data.owns(announcements, eq(announcements.id, id)));
      await recordAnnouncementEvent(data, caller, ANNOUNCEMENT_AUDIT_ACTIONS.deleted, id);
      return post.photoKey;
    });
    // After the transaction (API-15). If this fails, the hourly job removes the file.
    if (photoKey !== null) {
      await this.dropPhoto(hoaId, photoKey);
    }
    this.logger.event('announcement_deleted', {
      hoaId,
      announcementId: id,
      accountId: caller.accountId,
    });
  }

  /**
   * How a Product Owner reads the posts of an HOA: everything, also what has
   * ended, and never a change. Each look is in that HOA's audit trail.
   */
  support(caller: Caller, hoaId: number, page: number, now = new Date()): Promise<PostList> {
    return this.scope.run(hoaId, async (data) => {
      if ((await data.tx.$count(hoas, eq(hoas.id, hoaId))) === 0) {
        throw new NotFoundError();
      }
      await recordAnnouncementEvent(
        data,
        caller,
        ANNOUNCEMENT_AUDIT_ACTIONS.supportViewed,
        undefined,
        { page },
      );
      const today = await todayIn(data, now);
      const all = data.owns(announcements);
      return {
        items: await readPosts(data, undefined, all, today, {
          limit: POSTS_A_PAGE,
          offset: (page - 1) * POSTS_A_PAGE,
        }),
        total: await data.tx.$count(announcements, all),
        today,
      };
    });
  }

  /**
   * Removes stored photos that no post points to and that are older than a
   * day, for when a removal after a failed post or a delete did not work. It
   * never touches the photo of a post, and running it twice does no harm (API-14).
   */
  async cleanUpPhotos(now: Date): Promise<void> {
    const leftBehind = await this.scope.runAcrossHoas((tx) =>
      tx
        .select({ hoaId: announcementPhotos.hoaId, key: announcementPhotos.key })
        .from(announcementPhotos)
        .where(
          and(
            lte(announcementPhotos.createdAt, new Date(now.getTime() - LEFT_BEHIND_AFTER_MS)),
            notExists(
              tx
                .select({ id: announcements.id })
                .from(announcements)
                .where(eq(announcements.photoKey, announcementPhotos.key)),
            ),
          ),
        )
        .orderBy(asc(announcementPhotos.id))
        .limit(BATCH),
    );
    for (const { hoaId, key } of leftBehind) {
      await this.dropPhoto(hoaId, key);
    }
  }

  /** Draws the photo anew and stores it, before the transaction that saves the post (API-15). */
  private async storePhoto(hoaId: number, upload: Uint8Array): Promise<string> {
    const content = await readPhoto(upload);
    const key = newFileKey();
    await this.scope.run(hoaId, ({ tx }) => tx.insert(announcementPhotos).values({ hoaId, key }));
    try {
      await this.files.save(key, content, 'image/jpeg');
    } catch (error) {
      this.logger.error('announcement_photo_not_saved', error, { hoaId });
      await this.forgetPhoto(hoaId, key);
      throw new PhotoNotSavedError();
    }
    return key;
  }

  /** Removes a photo from the storage. It never fails: what is left is removed by the hourly job. */
  private async dropPhoto(hoaId: number, key: string): Promise<void> {
    try {
      await this.files.delete(key);
      await this.forgetPhoto(hoaId, key);
    } catch (error) {
      this.logger.error('announcement_photo_not_deleted', error, { hoaId });
    }
  }

  private async forgetPhoto(hoaId: number, key: string): Promise<void> {
    await this.scope.run(hoaId, (data) =>
      data.tx
        .delete(announcementPhotos)
        .where(data.owns(announcementPhotos, eq(announcementPhotos.key, key))),
    );
  }
}

interface SavedPost {
  readonly id: number;
  /** The same post had been saved by an earlier try. */
  readonly isRepeat: boolean;
  /** The notifications to email now. */
  readonly emailIds: readonly number[];
}

/** One action, one transaction (Decision 3): the post, the bell news, the emails to send and the audit entry. */
async function savePost(
  data: HoaData,
  caller: Caller,
  input: PostInput,
  photoKey: string | null,
  now: Date,
): Promise<SavedPost> {
  const today = await todayIn(data, now);
  checkEndDate(input.endsOn, today);
  const places: readonly Place[] = await checkPlaces(data, input.places ?? []);
  if (input.important) {
    // Two admins who post at once wait here for each other, so they cannot both pass the limit (Decision 6).
    await data.tx.select({ id: hoas.id }).from(hoas).where(eq(hoas.id, data.hoaId)).for('update');
    await checkImportantLimit(data, today);
  }
  const [post] = await data.tx
    .insert(announcements)
    .values({
      hoaId: data.hoaId,
      title: input.title,
      body: input.text,
      audience: input.audience,
      guardsSee: input.guardsSee ?? false,
      isImportant: input.important,
      endsOn: input.endsOn,
      photoKey,
      authorAccountId: caller.accountId,
      requestKey: input.requestKey,
      createdAt: now,
    })
    .onConflictDoNothing()
    .returning({ id: announcements.id });
  if (post === undefined) {
    const id = await findByRequestKey(data, caller, input.requestKey);
    if (id === undefined) {
      throw new Error('A post with this request key was expected.');
    }
    return { id, isRepeat: true, emailIds: [] };
  }
  if (places.length > 0) {
    await data.tx
      .insert(announcementPlaces)
      .values(places.map((place) => ({ hoaId: data.hoaId, announcementId: post.id, ...place })));
  }
  const readers = await data.tx
    .select({
      accountId: memberships.accountId,
      role: memberships.role,
      getsEmail: sql<boolean>`NOT ${memberships.announcementEmailsOff} AND NOT ${isLocked(now)}`,
    })
    .from(memberships)
    .innerJoin(accounts, eq(accounts.id, memberships.accountId))
    .innerJoin(announcements, data.owns(announcements, eq(announcements.id, post.id)))
    .where(isReaderOfPost(data));
  // A guard has no bell. Their row carries the email of an Important post, and the
  // notification on their phone of any post (add-phone-notifications, Decision 15).
  const told = readers;
  const emailIds: number[] = [];
  for (let from = 0; from < told.length; from += 1000) {
    const saved = await data.tx
      .insert(notifications)
      .values(
        told.slice(from, from + 1000).map(({ accountId, getsEmail }) => ({
          hoaId: data.hoaId,
          accountId,
          news: { kind: 'announcement' as const, announcementId: post.id },
          emailAfter: input.important && getsEmail ? emailAfter(now) : null,
          // The admin who wrote it has seen it.
          seenAt: accountId === caller.accountId ? now : null,
          createdAt: now,
        })),
      )
      .returning({ id: notifications.id, emailAfter: notifications.emailAfter });
    emailIds.push(...saved.filter((row) => row.emailAfter !== null).map((row) => row.id));
  }
  await markSeen(data, caller, [post.id]);
  const names = (await placeNames(data, [post.id])).get(post.id);
  await recordAnnouncementEvent(data, caller, ANNOUNCEMENT_AUDIT_ACTIONS.posted, post.id, {
    important: input.important,
    // As they are called today, so the trail still says it after a phase has another name.
    ...(names === undefined
      ? {}
      : { places: names.join('; '), guardsSee: input.guardsSee ?? false }),
    ...(input.important ? { day: today } : {}),
  });
  return { id: post.id, isRepeat: false, emailIds };
}

/**
 * The post that this admin saved with this request key, in their own HOA. The
 * key of another HOA or of another admin finds nothing (Decision 3).
 */
async function findByRequestKey(
  data: HoaData,
  caller: Caller,
  requestKey: string,
): Promise<number | undefined> {
  const [saved] = await data.tx
    .select({ id: announcements.id })
    .from(announcements)
    .where(
      data.owns(
        announcements,
        eq(announcements.authorAccountId, caller.accountId),
        eq(announcements.requestKey, requestKey),
      ),
    );
  return saved?.id;
}

/** An end date is today or later. One that an edit leaves as it was may be in the past: the post stays ended. */
function checkEndDate(endsOn: Day | null, today: Day, was?: Day | null): void {
  if (endsOn !== null && endsOn < today && endsOn !== was) {
    throw new InvalidInputError([{ field: 'endsOn', message: 'Choose today or later.' }]);
  }
}

/**
 * Counts the Important posts that went out today, from the audit trail, so one
 * that was deleted since still counts (Decision 6).
 */
function importantPostsOf(data: HoaData, today: Day): Promise<number> {
  return data.tx.$count(
    auditEntries,
    data.owns(
      auditEntries,
      eq(auditEntries.action, ANNOUNCEMENT_AUDIT_ACTIONS.posted),
      sql`${auditEntries.details} ->> 'day' = ${today}`,
    ),
  );
}

async function checkImportantLimit(data: HoaData, today: Day): Promise<void> {
  if ((await importantPostsOf(data, today)) >= IMPORTANT_POSTS_A_DAY) {
    throw new TooManyImportantError();
  }
}

/** The notifications in the bell about one post. */
function isNewsOf(announcementId: number): SQL {
  return sql`${notifications.news} ->> 'kind' = 'announcement' AND (${notifications.news} ->> 'announcementId')::bigint = ${announcementId}`;
}

/** Went out after the caller became active in the HOA, and they have no view of it (Decision 7). */
function isNewTo(data: HoaData, caller: Caller): SQL {
  const joined = data.tx
    .select({ at: sql`coalesce(${memberships.joinedAt}, ${memberships.createdAt})` })
    .from(memberships)
    .where(data.owns(memberships, eq(memberships.id, caller.membership?.id ?? 0)));
  const seen = data.tx
    .select({ id: announcementViews.id })
    .from(announcementViews)
    .where(
      data.owns(
        announcementViews,
        eq(announcementViews.announcementId, announcements.id),
        eq(announcementViews.accountId, caller.accountId),
      ),
    );
  return and(gte(announcements.createdAt, sql`(${joined})`), notExists(seen)) ?? notExists(seen);
}

/**
 * Posts with what the caller may know of them. Without a caller, or for an
 * admin, that includes the count. The pinned post is first while it shows.
 */
async function readPosts(
  data: HoaData,
  caller: Caller | undefined,
  which: SQL,
  today: Day,
  { limit, offset }: { readonly limit: number; readonly offset: number },
): Promise<PostView[]> {
  const role: HoaRole | undefined = caller?.membership?.role;
  const forAdmin = caller === undefined || role === 'hoa_admin';
  const reads = isReaderOfPost(data);
  const { timeZone } = await billingBasics(data);
  const rows = await data.tx
    .select({
      id: announcements.id,
      title: announcements.title,
      text: announcements.body,
      hasPhoto: sql<boolean>`${announcements.photoKey} IS NOT NULL`,
      isPinned: sql<boolean>`${announcements.isPinned} AND ${showing(today)}`,
      isImportant: announcements.isImportant,
      postedAt: announcements.createdAt,
      editedAt: announcements.editedAt,
      endsOn: announcements.endsOn,
      isNew: caller === undefined ? sql<boolean>`false` : sql<boolean>`${isNewTo(data, caller)}`,
      audience: announcements.audience,
      guardsSee: sql<boolean>`${announcements.audience} = 'everyone' OR ${announcements.guardsSee}`,
      hasEnded: sql<boolean>`${ended(today)}`,
      endDatePassed: sql<boolean>`coalesce(${lt(announcements.endsOn, today)}, false)`,
      endedAt: announcements.endedAt,
      postedBy: nameUnlessErased(accounts, announcements.hoaId, announcements.createdAt),
      seen: sql<number>`(
        SELECT count(*)::int FROM ${announcementViews}
        INNER JOIN ${memberships} ON ${memberships.accountId} = ${announcementViews.accountId}
        WHERE ${announcementViews.hoaId} = ${data.hoaId}
          AND ${announcementViews.announcementId} = ${announcements.id}
          AND ${reads}
      )`,
      readers: sql<number>`(SELECT count(*)::int FROM ${memberships} WHERE ${reads})`,
      // Admins and guards do not count: with them one household would pass as a group (Decision 8).
      isSmallGroup: sql<boolean>`${announcements.audience} = 'places' AND (
        SELECT count(*) FROM ${memberships} WHERE ${isResidentOfPost(data)}
      ) < ${SMALL_GROUP}`,
    })
    .from(announcements)
    .innerJoin(accounts, eq(accounts.id, announcements.authorAccountId))
    .where(which)
    .orderBy(
      desc(sql`${announcements.isPinned} AND ${showing(today)}`),
      desc(announcements.createdAt),
      desc(announcements.id),
    )
    .limit(limit)
    .offset(offset);
  const names = await placeNames(
    data,
    rows.filter(({ audience }) => audience === 'places').map(({ id }) => id),
  );
  return rows.map(
    ({
      postedAt,
      editedAt,
      audience,
      guardsSee,
      hasEnded,
      endDatePassed,
      endedAt,
      postedBy,
      seen,
      readers,
      isSmallGroup,
      ...rest
    }) => {
      const post = {
        ...rest,
        places: names.get(rest.id) ?? [],
        postedOn: dayIn(timeZone, postedAt),
        editedOn: editedAt === null ? null : dayIn(timeZone, editedAt),
      };
      const endedOn = endedAt === null ? null : dayIn(timeZone, endedAt);
      return forAdmin
        ? {
            ...post,
            admin: {
              audience,
              guardsSee,
              hasEnded,
              endDatePassed,
              endedOn,
              postedBy,
              seenBy: isSmallGroup ? null : { seen, readers },
            },
          }
        : post;
    },
  );
}

/** These posts were on the caller's screen. One statement, which leaves what is there already (Decision 7). */
async function markSeen(data: HoaData, caller: Caller, ids: readonly number[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  await data.tx
    .insert(announcementViews)
    .values(
      ids.map((announcementId) => ({
        hoaId: data.hoaId,
        announcementId,
        accountId: caller.accountId,
      })),
    )
    .onConflictDoNothing();
}

/** Someone in an HOA. Anyone else has nothing to read here. */
function readerOf({ membership }: Caller): Reader {
  if (membership === undefined) {
    throw new ForbiddenError();
  }
  return { role: membership.role, membershipId: membership.id };
}

/** Only an HOA Admin writes and changes posts, and only in their own HOA (SEC-2). */
function adminHoaOf({ membership }: Caller): number {
  if (membership?.role !== 'hoa_admin') {
    throw new ForbiddenError();
  }
  return membership.hoaId;
}
