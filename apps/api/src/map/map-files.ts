import { and, eq, inArray } from 'drizzle-orm';
import type { HoaData } from '../auth/hoa-scope.js';
import { PictureGoneError } from './map-errors.js';
import { type MapFileKind, mapFiles } from './map.schema.js';

/**
 * Call it before a draft points at these pictures. Refuses one this HOA does
 * not have, and keeps the cleanup job away from them until the save is done.
 */
export async function claimPictures(
  data: HoaData,
  kind: MapFileKind,
  keys: readonly string[],
): Promise<void> {
  const wanted = [...new Set(keys)];
  if (wanted.length === 0) {
    return;
  }
  const found = await data.tx
    .select({ key: mapFiles.key })
    .from(mapFiles)
    .where(
      data.owns(
        mapFiles,
        and(inArray(mapFiles.key, wanted), eq(mapFiles.kind, kind), eq(mapFiles.isGoing, false)),
      ),
    )
    .orderBy(mapFiles.id)
    .for('share');
  if (found.length < wanted.length) {
    throw new PictureGoneError();
  }
}
