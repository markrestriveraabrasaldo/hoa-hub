import { Injectable } from '@nestjs/common';
import { and, desc, eq, max, ne } from 'drizzle-orm';
import { accounts } from '../auth/auth.schema.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope } from '../auth/hoa-scope.js';
import { nameOrErased } from '../auth/erased.js';
import { NotFoundError } from '../errors/app-errors.js';
import { copyShapes, type Draft, dropRemovedLots, findDraft } from './draft.js';
import { releaseLock, requireLock } from './editing-lock.js';
import { runForEditor } from './editor-access.js';
import { MAP_AUDIT_ACTIONS, recordMapEvent } from './map-audit.js';
import { checkMap, type MapCheck } from './map-checks.js';
import { DraftChangedError } from './map-errors.js';
import type { PublishInput, RestoreInput } from './map-input.js';
import { mapLots, mapPlaces, mapRoads, mapVersions, planImages } from './map.schema.js';

/** Either the number of the version members see now, or what is in the way. */
export type PublishResult =
  { readonly published: number } | ({ readonly published: null } & MapCheck);

export interface MapVersionView {
  readonly number: number;
  readonly publishedAt: Date | null;
  readonly publishedBy: string | null;
  /** A Product Owner edited or published it. */
  readonly editedBySupport: boolean;
  /** The one members see. */
  readonly isCurrent: boolean;
}

/**
 * The map members see, and the ones they saw before (design Decision 3). Each
 * change here is one transaction, so members see the old map or the new one.
 */
@Injectable()
export class MapVersionsService {
  constructor(private readonly scope: HoaScope) {}

  /** What keeps the draft from being published, for the editor to show while one draws. */
  check(caller: Caller, hoaId: number): Promise<MapCheck> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      const [draft] = await data.tx
        .select({ id: mapVersions.id })
        .from(mapVersions)
        .where(data.owns(mapVersions, eq(mapVersions.status, 'draft')));
      return draft === undefined ? { problems: [], farAway: [] } : checkMap(data, draft.id);
    });
  }

  /** Makes the draft the map members see, unless something on it is not right. */
  publish(
    caller: Caller,
    hoaId: number,
    { basedOn, isFarConfirmed }: PublishInput,
  ): Promise<PublishResult> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      const done = await publishedFrom(data, basedOn);
      if (done !== undefined) {
        return { published: done };
      }
      await requireLock(data, caller);
      const draft = await sameDraft(data, basedOn);
      const check = await checkMap(data, draft.id);
      if (check.problems.length > 0 || (check.farAway.length > 0 && !isFarConfirmed)) {
        return { published: null, ...check };
      }

      await dropRemovedLots(data, draft.id);
      const number = await makeRoom(data);
      await data.tx
        .update(mapVersions)
        .set({
          ...publishedBy(caller, number),
          ...(caller.isProductOwner ? { editedBySupport: true } : {}),
        })
        .where(data.owns(mapVersions, eq(mapVersions.id, draft.id)));
      await recordMapEvent(data, caller, MAP_AUDIT_ACTIONS.published, {
        details: { version: number },
      });
      await releaseLock(data, caller);
      return { published: number };
    });
  }

  /** Publishes an earlier version again, as a new one. The draft goes, so that the next one starts from it. */
  restore(
    caller: Caller,
    hoaId: number,
    { number: from, basedOn }: RestoreInput & { readonly number: number },
  ): Promise<{ published: number }> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      const done = await publishedFrom(data, basedOn);
      if (done !== undefined) {
        return { published: done };
      }
      await requireLock(data, caller);
      const draft = await sameDraft(data, basedOn);
      const [earlier] = await data.tx
        .select({ id: mapVersions.id })
        .from(mapVersions)
        .where(
          data.owns(
            mapVersions,
            and(eq(mapVersions.number, from), eq(mapVersions.status, 'superseded')),
          ),
        );
      if (earlier === undefined) {
        throw new NotFoundError();
      }

      await deleteDraft(data, draft);
      const number = await makeRoom(data);
      const [restored] = await data.tx
        .insert(mapVersions)
        .values({
          hoaId,
          ...publishedBy(caller, number),
          editedBySupport: caller.isProductOwner,
          revision: basedOn,
        })
        .returning({ id: mapVersions.id });
      if (restored === undefined) {
        throw new Error('The database did not return the restored map.');
      }
      await copyShapes(data, earlier.id, restored.id);
      await dropRemovedLots(data, restored.id);
      await recordMapEvent(data, caller, MAP_AUDIT_ACTIONS.restored, {
        details: { version: number, from },
      });
      await releaseLock(data, caller);
      return { published: number };
    });
  }

  /** Every published version, newest first. */
  list(
    caller: Caller,
    hoaId: number,
    { page, pageSize }: PageInput,
  ): Promise<Page<MapVersionView>> {
    return runForEditor(this.scope, caller, hoaId, async (data) => {
      const isPublished = data.owns(mapVersions, ne(mapVersions.status, 'draft'));
      const items = await data.tx
        .select({
          number: mapVersions.number,
          publishedAt: mapVersions.publishedAt,
          publishedBy: nameOrErased(accounts, mapVersions.hoaId, mapVersions.publishedAt),
          editedBySupport: mapVersions.editedBySupport,
          status: mapVersions.status,
        })
        .from(mapVersions)
        .leftJoin(accounts, eq(accounts.id, mapVersions.publishedByAccountId))
        .where(isPublished)
        .orderBy(desc(mapVersions.number))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return {
        items: items.map(({ status, number, ...version }) => ({
          ...version,
          number: number ?? 0,
          isCurrent: status === 'published',
        })),
        total: await data.tx.$count(mapVersions, isPublished),
      };
    });
  }
}

/**
 * The number of the version members see, when it came from this save. Then the
 * answer to the same request was lost, and asking again changes nothing.
 */
async function publishedFrom(data: HoaData, revision: string): Promise<number | undefined> {
  const [version] = await data.tx
    .select({ number: mapVersions.number })
    .from(mapVersions)
    .where(
      data.owns(
        mapVersions,
        and(eq(mapVersions.status, 'published'), eq(mapVersions.revision, revision)),
      ),
    );
  return version?.number ?? undefined;
}

/** The draft, if it is still the one the caller has on the screen. */
async function sameDraft(data: HoaData, revision: string): Promise<Draft> {
  const draft = await findDraft(data);
  if (draft?.revision !== revision) {
    throw new DraftChangedError();
  }
  return draft;
}

/** Retires the version members see. Gives back the number for the next one. */
async function makeRoom(data: HoaData): Promise<number> {
  await data.tx
    .update(mapVersions)
    .set({ status: 'superseded', updatedAt: new Date() })
    .where(data.owns(mapVersions, eq(mapVersions.status, 'published')));
  const [last] = await data.tx
    .select({ number: max(mapVersions.number) })
    .from(mapVersions)
    .where(data.owns(mapVersions));
  return (last?.number ?? 0) + 1;
}

function publishedBy({ accountId }: Caller, number: number) {
  const now = new Date();
  return {
    status: 'published' as const,
    number,
    publishedByAccountId: accountId,
    publishedAt: now,
    updatedAt: now,
  };
}

async function deleteDraft(data: HoaData, { id }: Draft): Promise<void> {
  for (const table of [mapLots, mapPlaces, mapRoads, planImages]) {
    await data.tx.delete(table).where(data.owns(table, eq(table.versionId, id)));
  }
  await data.tx.delete(mapVersions).where(data.owns(mapVersions, eq(mapVersions.id, id)));
}
