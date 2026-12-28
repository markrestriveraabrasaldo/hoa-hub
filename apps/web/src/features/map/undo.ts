import { type Change, type Draft, PLAN_KEY } from './draft.ts';

/** How many steps can be undone. */
export const MAX_STEPS = 50;

/** One thing that was done to the draft, as the changes that take it back. */
export interface Step {
  readonly back: readonly Change[];
  /** What was being typed or slid. More of the same belongs to the same step. */
  readonly field: string | undefined;
}

/** The steps so far with one more, made by these changes to this draft. */
export function addStep(
  steps: readonly Step[],
  changes: readonly Change[],
  draft: Draft,
): readonly Step[] {
  const field =
    changes.length === 1 ? changes.map((change) => fieldOf(change, draft))[0] : undefined;
  if (field !== undefined && steps.at(-1)?.field === field) {
    return steps;
  }
  // The other way around, so that a lot is let go before another shape takes it.
  const back = changes.map(({ item: { key } }) => asItWas(key, draft)).toReversed();
  return [...steps, { back, field }].slice(-MAX_STEPS);
}

/** The change that makes this shape, or the plan, what it is in this draft. */
function asItWas(key: string, { lots, places, roads, plan }: Draft): Change {
  const lot = lots.find((each) => each.key === key);
  if (lot !== undefined) {
    return { kind: 'lot', item: lot };
  }
  const place = places.find((each) => each.key === key);
  if (place !== undefined) {
    return { kind: 'place', item: place };
  }
  const road = roads.find((each) => each.key === key);
  if (road !== undefined) {
    return { kind: 'road', item: road };
  }
  return key === PLAN_KEY
    ? { kind: 'plan', item: { key: PLAN_KEY, plan } }
    : { kind: 'removed', item: { key } };
}

/** Each letter that is typed is a change, and so is each move of the opacity. */
function fieldOf(change: Change, draft: Draft): string | undefined {
  const before = asItWas(change.item.key, draft);
  const named = (name: string) => `${change.item.key} ${name}`;
  if (change.kind === 'lot' && before.kind === 'lot') {
    return change.item.street === before.item.street ? undefined : named('street');
  }
  if (change.kind === 'place' && before.kind === 'place') {
    const { item } = change;
    const typed = (['name', 'openingHours', 'note'] as const).find(
      (each) => item[each] !== before.item[each],
    );
    return typed === undefined ? undefined : named(typed);
  }
  if (change.kind === 'plan' && before.kind === 'plan') {
    const isSlid =
      change.item.plan !== null &&
      change.item.plan.fileKey === before.item.plan?.fileKey &&
      change.item.plan.opacityPercent !== before.item.plan.opacityPercent;
    return isSlid ? named('opacity') : undefined;
  }
  return undefined;
}
