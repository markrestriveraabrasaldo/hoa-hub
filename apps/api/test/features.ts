import { hoaFeatures } from '../src/auth/auth.schema.js';
import type { HoaFeature } from '../src/auth/hoa-features.js';
import type { TestDatabase } from './test-database.js';

/** The switch of the Product Owner for one feature of one HOA, without the route. */
export async function turnFeature(
  database: TestDatabase,
  hoaId: number,
  feature: HoaFeature,
  isOn: boolean,
): Promise<void> {
  await database.across((tx) =>
    tx
      .insert(hoaFeatures)
      .values({ hoaId, feature, isOn })
      .onConflictDoUpdate({
        target: [hoaFeatures.hoaId, hoaFeatures.feature],
        set: { isOn, updatedAt: new Date() },
      }),
  );
}
