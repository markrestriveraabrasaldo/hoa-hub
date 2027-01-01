import { Inject, Injectable } from '@nestjs/common';
import { desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, memberships } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { featureIsOn } from '../auth/hoa-features.js';
import { HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { DATABASE, type Database } from '../database/database.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { notifications } from '../notifications/notifications.schema.js';
import { DEFAULT_SITE } from './default-site.js';
import { DETAIL_NAMES, isSameContent, type SiteContent, type SiteDetails } from './site-content.js';
import { siteVersions } from './site.schema.js';

/** What everyone sees. */
export interface LiveSite {
  readonly content: SiteContent;
  /** From when the privacy policy and the terms count. */
  readonly policyAt: Date;
}

/** A version that went live. */
export interface SiteVersion {
  readonly id: number;
  readonly publishedAt: Date;
  /** Who put it live. Empty when that account was erased since. */
  readonly publishedBy: string | null;
}

/** What a Product Owner works on. */
export interface SiteDraft {
  readonly content: SiteContent;
  /** When the draft was saved last. Empty while there is none, and `content` is then what is live. */
  readonly savedAt: Date | null;
  readonly live: SiteVersion | null;
}

/** Who is told in the app. A guard and a Product Owner have no bell. */
const TOLD_ROLES = ['hoa_member', 'hoa_admin', 'estate_admin'] as const;

/** The public pages: what is live, the draft, and the versions before (add-public-pages). */
@Injectable()
export class SiteService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly scope: HoaScope,
  ) {}

  /** Nothing until a Product Owner put a version live. */
  async live(): Promise<LiveSite | null> {
    const [row] = await this.db
      .select({ content: siteVersions.content, policyAt: siteVersions.policyAt })
      .from(siteVersions)
      .where(isNotNull(siteVersions.publishedAt))
      .orderBy(desc(siteVersions.publishedAt), desc(siteVersions.id))
      .limit(1);
    // A version that is live always has the date: `publish` sets both.
    return row === undefined || row.policyAt === null
      ? null
      : { content: row.content, policyAt: row.policyAt };
  }

  async draft(): Promise<SiteDraft> {
    const [draft] = await this.db
      .select({ content: siteVersions.content, savedAt: siteVersions.updatedAt })
      .from(siteVersions)
      .where(isNull(siteVersions.publishedAt));
    const [live] = await this.versions(1);
    if (draft !== undefined) {
      return { ...draft, live: live ?? null };
    }
    return {
      content: live === undefined ? DEFAULT_SITE : await this.contentOf(live.id),
      savedAt: null,
      live: live ?? null,
    };
  }

  /**
   * There is one draft. The last save wins, also when two first saves come at
   * the same moment: the one that finds the other's draft in its way waits for
   * it, and then writes over it.
   */
  async saveDraft(caller: Caller, content: SiteContent, now = new Date()): Promise<void> {
    const write = () =>
      this.db
        .update(siteVersions)
        .set({ content, accountId: caller.accountId, updatedAt: now })
        .where(isNull(siteVersions.publishedAt))
        .returning({ id: siteVersions.id });
    if ((await write()).length > 0) {
      return;
    }
    const added = await this.db
      .insert(siteVersions)
      .values({ content, accountId: caller.accountId })
      // The index that keeps one draft (`site_versions_one_draft`).
      .onConflictDoNothing()
      .returning({ id: siteVersions.id });
    if (added.length === 0) {
      await write();
    }
  }

  async dropDraft(): Promise<void> {
    await this.db.delete(siteVersions).where(isNull(siteVersions.publishedAt));
  }

  /**
   * Shows the draft to everyone. The date of the policy and the terms moves
   * only when they or a detail changed (Decision 6). Telling people needs an
   * earlier version: the first one changes nothing for anyone.
   */
  publish(caller: Caller, tellEveryone: boolean, now = new Date()): Promise<void> {
    // Across HOAs, because the notes go to people of every HOA and estate.
    return this.scope.runAcrossHoas(async (tx) => {
      const [draft] = await tx
        .select({ id: siteVersions.id, content: siteVersions.content })
        .from(siteVersions)
        .where(isNull(siteVersions.publishedAt))
        .for('update');
      const [before] = await tx
        .select({ content: siteVersions.content, policyAt: siteVersions.policyAt })
        .from(siteVersions)
        .where(isNotNull(siteVersions.publishedAt))
        .orderBy(desc(siteVersions.publishedAt), desc(siteVersions.id))
        .limit(1);
      if (draft === undefined || isSameContent(draft.content, before?.content)) {
        throw new InvalidInputError([
          { field: '', message: 'Nothing changed since the version that is live.' },
        ]);
      }
      refuseEmptyDetails(draft.content.details);
      await tx
        .update(siteVersions)
        .set({
          accountId: caller.accountId,
          publishedAt: now,
          policyAt:
            before !== undefined && isSamePolicy(draft.content, before.content)
              ? before.policyAt
              : now,
          updatedAt: now,
        })
        .where(eq(siteVersions.id, draft.id));
      if (tellEveryone && before !== undefined) {
        await tellPeople(tx);
      }
    });
  }

  /** The versions that went live, the newest first. */
  async list({ page, pageSize }: PageInput): Promise<Page<SiteVersion>> {
    return {
      items: await this.versions(pageSize, (page - 1) * pageSize),
      total: await this.db.$count(siteVersions, isNotNull(siteVersions.publishedAt)),
    };
  }

  /** One version that went live, to read it again. */
  async version(id: number): Promise<LiveSite> {
    const [row] = await this.db
      .select({ content: siteVersions.content, policyAt: siteVersions.policyAt })
      .from(siteVersions)
      .where(eq(siteVersions.id, id));
    if (row === undefined || row.policyAt === null) {
      throw new NotFoundError();
    }
    return { content: row.content, policyAt: row.policyAt };
  }

  private async versions(limit: number, offset = 0): Promise<SiteVersion[]> {
    const rows = await this.db
      .select({
        id: siteVersions.id,
        publishedAt: siteVersions.publishedAt,
        publishedBy: sql<
          string | null
        >`CASE WHEN ${accounts.erasedAt} IS NULL THEN ${accounts.name} END`,
      })
      .from(siteVersions)
      .innerJoin(accounts, eq(accounts.id, siteVersions.accountId))
      .where(isNotNull(siteVersions.publishedAt))
      .orderBy(desc(siteVersions.publishedAt), desc(siteVersions.id))
      .limit(limit)
      .offset(offset);
    // The query asked for versions that went live, so each has the time.
    return rows.flatMap(({ publishedAt, ...row }) =>
      publishedAt === null ? [] : [{ ...row, publishedAt }],
    );
  }

  private async contentOf(id: number): Promise<SiteContent> {
    return (await this.version(id)).content;
  }
}

function refuseEmptyDetails(details: SiteDetails): void {
  const empty = DETAIL_NAMES.filter(([key]) => details[key] === '');
  if (empty.length > 0) {
    throw new InvalidInputError(
      empty.map(([key, name]) => ({ field: `details.${key}`, message: `Fill in ${name}.` })),
    );
  }
}

function isSamePolicy(one: SiteContent, other: SiteContent): boolean {
  return (
    isSameContent(one.details, other.details) &&
    isSameContent(one.privacy, other.privacy) &&
    isSameContent(one.terms, other.terms)
  );
}

/**
 * One line in the bell of each active member and admin, in one statement
 * (Decision 7). Not emailed. The pages are of the whole app, so the phone of
 * someone in several HOAs is told once, by one that has phone notifications on.
 */
async function tellPeople(tx: Transaction): Promise<void> {
  await tx.execute(sql`
    INSERT INTO ${notifications} (hoa_id, estate_id, account_id, news, push_after)
    SELECT ${memberships.hoaId}, ${memberships.estateId}, ${memberships.accountId}, '{"kind":"pages_changed"}'::jsonb,
      CASE WHEN row_number() OVER (
        PARTITION BY ${memberships.accountId}
        ORDER BY ${featureIsOn(memberships.hoaId, 'phone_notifications')} DESC, ${memberships.id}
      ) = 1 THEN now() END
    FROM ${memberships}
    WHERE ${memberships.status} = 'active' AND ${inArray(memberships.role, TOLD_ROLES)}
  `);
}
