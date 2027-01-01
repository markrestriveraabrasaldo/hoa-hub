import { and, eq, not, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { hoaFeatures, hoas } from './auth.schema.js';
import type { HoaData, Transaction } from './hoa-scope.js';

/**
 * What a Product Owner can turn on and off for each HOA (add-hoa-features).
 * Every new feature that an HOA could do without gets a line here, with
 * `startsOn: false`, and `@Needs` on its routes. No migration is needed: an HOA
 * without a row for a feature has it as it starts.
 */
export const HOA_FEATURE_IDS = [
  'dues',
  'gate_passes',
  'map',
  'announcements',
  'phone_notifications',
] as const;
export type HoaFeature = (typeof HOA_FEATURE_IDS)[number];
export const HOA_FEATURES: Readonly<Record<HoaFeature, { readonly startsOn: boolean }>> = {
  dues: { startsOn: true },
  gate_passes: { startsOn: true },
  map: { startsOn: true },
  announcements: { startsOn: false },
  phone_notifications: { startsOn: false },
};

/** The features that are on, from what is saved of an HOA. */
export function featuresOn(saved: Readonly<Record<string, boolean>>): readonly HoaFeature[] {
  return HOA_FEATURE_IDS.filter((feature) => saved[feature] ?? HOA_FEATURES[feature].startsOn);
}

/** What is saved of this HOA, for `featuresOn`. In a query that joins other tables. */
export const savedFeatures = (hoaId: AnyPgColumn): SQL<Record<string, boolean>> => sql<
  Record<string, boolean>
>`(
  SELECT coalesce(jsonb_object_agg(${hoaFeatures.feature}, ${hoaFeatures.isOn}), '{}')
  FROM ${hoaFeatures} WHERE ${hoaFeatures.hoaId} = ${hoaId}
)`;

/** Whether the HOA of a row has the feature on, for a `where` across HOAs. */
export const featureIsOn = (hoaId: AnyPgColumn, feature: HoaFeature): SQL => sql`coalesce(
  (SELECT ${hoaFeatures.isOn} FROM ${hoaFeatures}
   WHERE ${hoaFeatures.hoaId} = ${hoaId} AND ${hoaFeatures.feature} = ${feature}),
  ${HOA_FEATURES[feature].startsOn}::boolean
)`;

/** For work that has no signed-in person of this HOA, such as a visitor's link. */
export async function hasFeature(
  { tx, hoaId }: Pick<HoaData, 'tx' | 'hoaId'>,
  feature: HoaFeature,
): Promise<boolean> {
  const [saved] = await tx
    .select({ isOn: hoaFeatures.isOn })
    .from(hoaFeatures)
    .where(and(eq(hoaFeatures.hoaId, hoaId), eq(hoaFeatures.feature, feature)));
  return saved?.isOn ?? HOA_FEATURES[feature].startsOn;
}

/** The HOAs that have the feature off. `tx` must see all HOAs. */
export async function hoasWithout(
  tx: Transaction,
  feature: HoaFeature,
): Promise<ReadonlySet<number>> {
  const without = await tx
    .select({ id: hoas.id })
    .from(hoas)
    .where(not(featureIsOn(hoas.id, feature)));
  return new Set(without.map(({ id }) => id));
}
