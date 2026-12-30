import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { AUDIT_ACTIONS } from './audit.js';
import { auditEntries, hoaContacts, memberships } from './auth.schema.js';
import type { Caller } from './caller.js';
import { type HoaData, HoaScope } from './hoa-scope.js';

/** From when to when an office is open, such as `08:00` to `17:00`. */
export interface OpenHours {
  readonly open: string;
  readonly close: string;
}

/** What an HOA Admin wrote. Whatever they left out is empty, and a day without hours is closed. */
export interface HoaContact {
  readonly phone: string | null;
  readonly email: string | null;
  readonly place: string | null;
  readonly weekdays: OpenHours | null;
  readonly saturday: OpenHours | null;
  readonly sunday: OpenHours | null;
}

/** How residents reach their HOA (hoa-contact spec). */
@Injectable()
export class HoaContactService {
  constructor(private readonly scope: HoaScope) {}

  /** Of the caller's own HOA, or of the one they asked to join. Nothing when it has not said. */
  async get(caller: Caller): Promise<HoaContact | null> {
    const hoaId = caller.membership?.hoaId ?? (await this.askedToJoin(caller));
    return hoaId === undefined ? null : this.scope.run(hoaId, readContact);
  }

  change(caller: Caller, contact: HoaContact, now = new Date()): Promise<void> {
    return this.scope.runFor(caller, async (data) => {
      const { weekdays, saturday, sunday, ...ways } = contact;
      const row = {
        ...ways,
        weekdaysOpen: weekdays?.open ?? null,
        weekdaysClose: weekdays?.close ?? null,
        saturdayOpen: saturday?.open ?? null,
        saturdayClose: saturday?.close ?? null,
        sundayOpen: sunday?.open ?? null,
        sundayClose: sunday?.close ?? null,
      };
      await data.tx
        .insert(hoaContacts)
        .values({ hoaId: data.hoaId, ...row })
        .onConflictDoUpdate({ target: hoaContacts.hoaId, set: { ...row, updatedAt: now } });
      // Not what it says: a number can be someone's own, and an entry stays for good.
      await data.tx.insert(auditEntries).values({
        hoaId: data.hoaId,
        actorAccountId: caller.accountId,
        action: AUDIT_ACTIONS.contactDetailsChanged,
        targetType: 'hoa',
        targetId: data.hoaId,
      });
    });
  }

  /** The HOA that has not let the caller in, by their newest request. */
  private askedToJoin(caller: Caller): Promise<number | undefined> {
    if (caller.estateMembership !== undefined || caller.isProductOwner) {
      return Promise.resolve(undefined);
    }
    // Across HOAs: without an active membership the caller has no HOA to open.
    // It reads only the caller's own row.
    return this.scope.runAcrossHoas(async (tx) => {
      const [request] = await tx
        .select({ hoaId: memberships.hoaId })
        .from(memberships)
        .where(
          and(
            eq(memberships.accountId, caller.accountId),
            inArray(memberships.status, ['pending', 'rejected', 'expired']),
          ),
        )
        .orderBy(desc(memberships.id))
        .limit(1);
      return request?.hoaId ?? undefined;
    });
  }
}

async function readContact(data: HoaData): Promise<HoaContact | null> {
  const [row] = await data.tx.select().from(hoaContacts).where(data.owns(hoaContacts));
  if (row === undefined) {
    return null;
  }
  const { phone, email, place } = row;
  return {
    phone,
    email,
    place,
    weekdays: hoursOf(row.weekdaysOpen, row.weekdaysClose),
    saturday: hoursOf(row.saturdayOpen, row.saturdayClose),
    sunday: hoursOf(row.sundayOpen, row.sundayClose),
  };
}

function hoursOf(open: string | null, close: string | null): OpenHours | null {
  return open === null || close === null ? null : { open, close };
}
