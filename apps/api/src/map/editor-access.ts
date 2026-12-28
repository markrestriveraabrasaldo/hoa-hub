import type { Caller } from '../auth/caller.js';
import type { HoaData, HoaScope } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';

/**
 * One transaction in the HOA of the address, when the caller may edit its map.
 * To an admin, another HOA's map does not exist. The role was checked by the
 * guard.
 */
export function runForEditor<T>(
  scope: HoaScope,
  caller: Caller,
  hoaId: number,
  work: (data: HoaData) => Promise<T>,
): Promise<T> {
  if (!caller.isProductOwner && caller.membership?.hoaId !== hoaId) {
    return Promise.reject(new NotFoundError());
  }
  return scope.run(hoaId, work);
}
