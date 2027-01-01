import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { announcements } from '../announcements/announcements.schema.js';
import { showing, todayIn } from '../announcements/readers.js';
import { FEATURE_AUDIT_ACTIONS } from '../auth/audit.js';
import type { Page, PageInput } from '../auth/auth-input.js';
import { accounts, auditEntries, hoaFeatures, hoas } from '../auth/auth.schema.js';
import type { Caller } from '../auth/caller.js';
import { HOA_FEATURE_IDS, HOA_FEATURES, type HoaFeature } from '../auth/hoa-features.js';
import { HoaData, HoaScope, type Transaction } from '../auth/hoa-scope.js';
import { NotFoundError } from '../errors/app-errors.js';
import { passes, visits } from '../gate-pass/gate-pass.schema.js';
import { waitingPasses } from '../gate-pass/pass-approvals.service.js';
import { AppLogger } from '../logging/app-logger.js';
import { mapLots, mapVersions } from '../map/map.schema.js';
import { skipMonthsOff } from '../payments/dues-settings.service.js';
import { paidByCharge } from '../payments/ledger.js';
import { forgetWaiting, peopleWithDevices } from '../push/push-delivery.service.js';
import { charges, payments, refundRequests } from '../payments/payments.schema.js';
import { waitingRefunds } from '../payments/refunds.service.js';
import { waitingPayments } from '../payments/reviews.service.js';

/** What stops when a feature is turned off. Counts only, nobody's details. */
export interface StillOpen {
  readonly what:
    | 'unpaid_bills'
    | 'payments_to_review'
    | 'credit_to_send_back'
    | 'active_passes'
    | 'passes_to_approve'
    | 'visitors_inside'
    | 'lots_on_map'
    | 'posts_showing'
    | 'people_with_notifications';
  readonly count: number;
}

export interface FeatureView {
  readonly id: HoaFeature;
  readonly isOn: boolean;
  /** Without what there is none of. */
  readonly open: readonly StillOpen[];
}

export interface FeatureEvent {
  readonly id: number;
  readonly at: Date;
  readonly feature: HoaFeature;
  readonly isOn: boolean;
  readonly actorName: string;
}

/** What a Product Owner turns on and off for one HOA (hoa-features spec). What is off is closed by `@Needs`. */
@Injectable()
export class FeaturesService {
  constructor(
    private readonly scope: HoaScope,
    private readonly logger: AppLogger,
  ) {}

  list(hoaId: number, now = new Date()): Promise<readonly FeatureView[]> {
    return this.scope.run(hoaId, async (data) => {
      await findHoa(data.tx, hoaId);
      const saved = await data.tx
        .select({ feature: hoaFeatures.feature, isOn: hoaFeatures.isOn })
        .from(hoaFeatures)
        .where(data.owns(hoaFeatures));
      const views: FeatureView[] = [];
      for (const id of HOA_FEATURE_IDS) {
        const open = await OPEN[id](data, now);
        views.push({
          id,
          isOn: saved.find(({ feature }) => feature === id)?.isOn ?? HOA_FEATURES[id].startsOn,
          open: open.filter((some) => some.count > 0),
        });
      }
      return views;
    });
  }

  /** Every change, newest first. */
  history(hoaId: number, { page, pageSize }: PageInput): Promise<Page<FeatureEvent>> {
    // Across HOAs, because the entries are in the trail of nobody: an HOA is not told.
    return this.scope.runAcrossHoas(async (tx) => {
      await findHoa(tx, hoaId);
      const ofThisHoa = and(
        inArray(auditEntries.action, Object.values(FEATURE_AUDIT_ACTIONS)),
        eq(auditEntries.targetType, 'hoa'),
        eq(auditEntries.targetId, hoaId),
      );
      const items = await tx
        .select({
          id: auditEntries.id,
          at: auditEntries.createdAt,
          feature: sql<HoaFeature>`${auditEntries.details} ->> 'feature'`,
          isOn: sql<boolean>`${auditEntries.action} = ${FEATURE_AUDIT_ACTIONS.turnedOn}`,
          actorName: accounts.name,
        })
        .from(auditEntries)
        .innerJoin(accounts, eq(accounts.id, auditEntries.actorAccountId))
        .where(ofThisHoa)
        .orderBy(desc(auditEntries.createdAt), desc(auditEntries.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { items, total: await tx.$count(auditEntries, ofThisHoa) };
    });
  }

  /** It counts from the next request of anyone in the HOA. Nothing of the feature is deleted. */
  async change(
    { accountId }: Caller,
    {
      hoaId,
      feature,
      isOn,
    }: { readonly hoaId: number; readonly feature: HoaFeature; readonly isOn: boolean },
    now = new Date(),
  ): Promise<void> {
    const isChanged = await this.scope.runAcrossHoas(async (tx) => {
      // Two Product Owners who switch at once wait here for each other.
      await findHoa(tx, hoaId, { isLocked: true });
      const data = new HoaData(tx, hoaId);
      const [saved] = await tx
        .select({ isOn: hoaFeatures.isOn, since: hoaFeatures.updatedAt })
        .from(hoaFeatures)
        .where(data.owns(hoaFeatures, eq(hoaFeatures.feature, feature)));
      if ((saved?.isOn ?? HOA_FEATURES[feature].startsOn) === isOn) {
        return false;
      }
      if (feature === 'dues' && isOn && saved !== undefined) {
        await skipMonthsOff(data, saved.since, now);
      }
      if (feature === 'phone_notifications') {
        // What waits is not sent later, and what happened while it was off is never sent.
        await forgetWaiting(data);
      }
      await tx
        .insert(hoaFeatures)
        .values({ hoaId, feature, isOn, updatedAt: now })
        .onConflictDoUpdate({
          target: [hoaFeatures.hoaId, hoaFeatures.feature],
          set: { isOn, updatedAt: now },
        });
      await tx.insert(auditEntries).values({
        actorAccountId: accountId,
        action: isOn ? FEATURE_AUDIT_ACTIONS.turnedOn : FEATURE_AUDIT_ACTIONS.turnedOff,
        targetType: 'hoa',
        targetId: hoaId,
        details: { feature },
      });
      return true;
    });
    if (isChanged) {
      this.logger.event('hoa_feature_changed', { hoaId, accountId, feature, isOn });
    }
  }
}

async function findHoa(tx: Transaction, hoaId: number, { isLocked = false } = {}): Promise<void> {
  const query = tx.select({ id: hoas.id }).from(hoas).where(eq(hoas.id, hoaId));
  const [hoa] = await (isLocked ? query.for('update') : query);
  if (hoa === undefined) {
    throw new NotFoundError();
  }
}

/** What is still open in each feature. A new one says here what would stop. */
const OPEN: Record<HoaFeature, (data: HoaData, now: Date) => Promise<readonly StillOpen[]>> = {
  dues: async (data) => {
    const paid = paidByCharge(data);
    const [unpaid] = await data.tx
      .select({ count: count() })
      .from(charges)
      .leftJoin(paid, eq(paid.chargeId, charges.id))
      .where(data.owns(charges, gt(charges.amount, sql`coalesce(${paid.paid}, 0)`)));
    return [
      { what: 'unpaid_bills', count: unpaid?.count ?? 0 },
      {
        what: 'payments_to_review',
        count: await data.tx.$count(payments, waitingPayments(data)),
      },
      {
        what: 'credit_to_send_back',
        count: await data.tx.$count(refundRequests, waitingRefunds(data)),
      },
    ];
  },
  gate_passes: async (data, now) => {
    const isLive = gt(passes.endsAt, now);
    const [inside] = await data.tx
      .select({ count: count() })
      .from(visits)
      .innerJoin(passes, eq(passes.id, visits.passId))
      .where(data.owns(visits, eq(visits.status, 'in'), isLive));
    return [
      {
        what: 'active_passes',
        count: await data.tx.$count(passes, data.owns(passes, eq(passes.status, 'active'), isLive)),
      },
      {
        what: 'passes_to_approve',
        count: await data.tx.$count(passes, waitingPasses(data, now)),
      },
      { what: 'visitors_inside', count: inside?.count ?? 0 },
    ];
  },
  map: async (data) => {
    const [onMap] = await data.tx
      .select({ count: count() })
      .from(mapLots)
      .innerJoin(mapVersions, eq(mapVersions.id, mapLots.versionId))
      .where(data.owns(mapLots, eq(mapVersions.status, 'published')));
    return [{ what: 'lots_on_map', count: onMap?.count ?? 0 }];
  },
  announcements: async (data, now) => [
    {
      what: 'posts_showing',
      count: await data.tx.$count(
        announcements,
        data.owns(announcements, showing(await todayIn(data, now))),
      ),
    },
  ],
  phone_notifications: async (data) => [
    { what: 'people_with_notifications', count: await peopleWithDevices(data) },
  ],
};
