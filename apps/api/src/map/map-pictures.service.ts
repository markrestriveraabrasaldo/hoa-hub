import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, exists, isNotNull, isNull, lte, not, or, type SQL } from 'drizzle-orm';
import type { Caller } from '../auth/caller.js';
import { type HoaData, HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { InvalidInputError, NotFoundError } from '../errors/app-errors.js';
import { FileStorage, newFileKey } from '../files/file-storage.js';
import { ScheduledJobs } from '../jobs/scheduled-jobs.js';
import { AppLogger } from '../logging/app-logger.js';
import { requireLock } from './editing-lock.js';
import { runForEditor } from './editor-access.js';
import { PictureNotSavedError } from './map-errors.js';
import { readPicture } from './map-picture.js';
import { type MapFileKind, mapFiles, mapPlaces, planImages } from './map.schema.js';

/**
 * How long a picture that no version shows is kept. Longer than the 7 days in
 * which an editor may still bring back changes that show it (Decision 11).
 */
const KEPT_FOR_MS = 8 * 24 * 60 * 60 * 1000;
/** How many files are deleted at a time. */
const BATCH = 200;

/** A stored picture, for a draft to point at in the next save. */
export interface StoredPicture {
  readonly fileKey: string;
  readonly width: number;
  readonly height: number;
}

/** Keeps the plans and the place photos of every map (design Decision 5). */
@Injectable()
export class MapPicturesService implements OnModuleInit {
  constructor(
    private readonly scope: HoaScope,
    private readonly files: FileStorage,
    private readonly jobs: ScheduledJobs,
    private readonly logger: AppLogger,
  ) {}

  onModuleInit(): void {
    this.jobs.everyHour('map_picture_cleanup', () => this.cleanUp(new Date()));
  }

  /** Stores a picture. The draft does not change until a save points at it. */
  async add(
    caller: Caller,
    hoaId: number,
    kind: MapFileKind,
    upload: Uint8Array | undefined,
  ): Promise<StoredPicture> {
    await runForEditor(this.scope, caller, hoaId, (data) => requireLock(data, caller));
    if (upload === undefined) {
      throw new InvalidInputError([{ field: kind, message: 'Pick a file.' }]);
    }
    const { content, width, height } = await readPicture(kind, upload);
    const key = newFileKey();
    await this.scope.run(hoaId, ({ tx }) => tx.insert(mapFiles).values({ hoaId, key, kind }));
    try {
      await this.files.save(key, content, 'image/jpeg');
    } catch (error) {
      this.logger.error('map_picture_not_saved', error, { hoaId });
      throw new PictureNotSavedError();
    }
    return { fileKey: key, width, height };
  }

  /** A link that opens a picture for a minute, for those who may see the draft. */
  async linkTo(caller: Caller, hoaId: number, key: string): Promise<{ url: string }> {
    await runForEditor(this.scope, caller, hoaId, async (data) => {
      const [file] = await data.tx
        .select({ id: mapFiles.id })
        .from(mapFiles)
        .where(data.owns(mapFiles, eq(mapFiles.key, key), eq(mapFiles.isGoing, false)));
      if (file === undefined) {
        throw new NotFoundError();
      }
    });
    return { url: await this.files.linkTo(key) };
  }

  /** Deletes the pictures that no version has shown for a while. One that fails is tried again the next hour. */
  async cleanUp(now: Date): Promise<void> {
    const due = await this.scope.runAcrossHoas(async (tx) => {
      const shown = isShown(tx);
      await tx
        .update(mapFiles)
        .set({ unusedSince: null })
        .where(and(isNotNull(mapFiles.unusedSince), eq(mapFiles.isGoing, false), shown));
      await tx
        .update(mapFiles)
        .set({ unusedSince: now })
        .where(and(isNull(mapFiles.unusedSince), not(shown)));
      return tx
        .select({ hoaId: mapFiles.hoaId, key: mapFiles.key })
        .from(mapFiles)
        .where(lte(mapFiles.unusedSince, new Date(now.getTime() - KEPT_FOR_MS)))
        .orderBy(asc(mapFiles.unusedSince))
        .limit(BATCH);
    });
    for (const { hoaId, key } of due) {
      try {
        if (await this.scope.run(hoaId, (data) => letGo(data, key))) {
          await this.files.delete(key);
          await this.scope.run(hoaId, (data) =>
            data.tx.delete(mapFiles).where(data.owns(mapFiles, eq(mapFiles.key, key))),
          );
        }
      } catch (error) {
        this.logger.error('map_picture_not_deleted', error, { hoaId });
      }
    }
  }
}

/** Keeps drafts from taking this picture. False when one took it just now. */
async function letGo(data: HoaData, key: string): Promise<boolean> {
  // Waits for a save that is about to show it.
  await data.tx
    .select({ id: mapFiles.id })
    .from(mapFiles)
    .where(data.owns(mapFiles, eq(mapFiles.key, key)))
    .for('update');
  const going = await data.tx
    .update(mapFiles)
    .set({ isGoing: true })
    .where(data.owns(mapFiles, eq(mapFiles.key, key), not(isShown(data.tx))))
    .returning({ id: mapFiles.id });
  return going.length > 0;
}

/** Whether any version of a map shows the file. */
function isShown(tx: Transaction): SQL {
  const shown = or(
    exists(
      tx.select({ id: planImages.id }).from(planImages).where(eq(planImages.fileKey, mapFiles.key)),
    ),
    exists(
      tx.select({ id: mapPlaces.id }).from(mapPlaces).where(eq(mapPlaces.photoKey, mapFiles.key)),
    ),
  );
  if (shown === undefined) {
    throw new Error('A condition is missing.');
  }
  return shown;
}
