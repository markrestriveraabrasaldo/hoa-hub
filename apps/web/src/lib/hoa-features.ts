/**
 * What a Product Owner can turn on and off for each HOA (add-hoa-features). A
 * new feature that an HOA could do without gets a line here and in the backend,
 * and `needs` on its menu items and its pages.
 */
export const HOA_FEATURES = [
  'dues',
  'gate_passes',
  'map',
  'announcements',
  'phone_notifications',
] as const;
export type HoaFeature = (typeof HOA_FEATURES)[number];

export const FEATURE_NAMES: Record<HoaFeature, string> = {
  dues: 'Dues and payments',
  gate_passes: 'Gate passes',
  map: 'Map',
  announcements: 'Announcements',
  phone_notifications: 'Phone notifications',
};
