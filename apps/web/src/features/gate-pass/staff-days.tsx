import { useId } from 'react';
import fieldStyles from '../../components/radio-field.module.css';
import { RadioField } from '../../components/radio-field.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError } from '../../lib/form.ts';
import type { PassDetails } from './passes-api.ts';
import styles from './passes.module.css';
import { DAY_NAMES, type Work } from './work-days.ts';

const MONTHS = [1, 3, 6] as const;

export interface StaffPlan extends Work {
  readonly months: number;
}

export const USUAL_PLAN: StaffPlan = {
  workDays: [1, 2, 3, 4, 5, 6],
  workFrom: '07:00',
  workTo: '18:00',
  months: 6,
};

/** The days and hours of an old pass, and the usual ones for what it does not have. */
export function planOf({ workDays, workFrom, workTo }: PassDetails): StaffPlan {
  return {
    ...USUAL_PLAN,
    ...(workDays === null ? {} : { workDays }),
    ...(workFrom === null ? {} : { workFrom }),
    ...(workTo === null ? {} : { workTo }),
  };
}

/** The last day of a pass that starts today, the way the backend counts it. */
export function lastDayOf(today: string, months: number): string {
  const [year = 0, month = 0, day = 0] = today.split('-').map(Number);
  // Day 0 is the last day of the month before.
  const longest = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, longest)))
    .toISOString()
    .slice(0, 10);
}

/** On which days household staff come, between which hours and for how long. */
export function StaffDays({
  plan,
  onChange,
  error,
}: {
  readonly plan: StaffPlan;
  readonly onChange: (plan: StaffPlan) => void;
  readonly error: Error | null;
}) {
  const errorId = useId();
  const wrongDays = fieldError(error, 'workDays');
  return (
    <>
      <fieldset
        className={styles.days}
        aria-invalid={wrongDays !== undefined}
        aria-describedby={wrongDays === undefined ? undefined : errorId}
      >
        <legend className={fieldStyles.legend}>Which days do they come?</legend>
        <div className={styles.dayChoices}>
          {DAY_NAMES.map((name, day) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={plan.workDays.includes(day)}
                onChange={({ target }) => {
                  const others = plan.workDays.filter((one) => one !== day);
                  onChange({
                    ...plan,
                    workDays: target.checked
                      ? [...others, day].toSorted((one, other) => one - other)
                      : others,
                  });
                }}
              />
              <span>{name}</span>
            </label>
          ))}
        </div>
        {wrongDays === undefined ? null : (
          <p id={errorId} className={fieldStyles.error}>
            {wrongDays}
          </p>
        )}
      </fieldset>
      <div className={styles.hours}>
        <TextField
          label="From"
          name="workFrom"
          type="time"
          autoComplete="off"
          defaultValue={plan.workFrom}
          onType={(workFrom) => {
            onChange({ ...plan, workFrom });
          }}
          error={fieldError(error, 'workFrom')}
        />
        <TextField
          label="To"
          name="workTo"
          type="time"
          autoComplete="off"
          defaultValue={plan.workTo}
          onType={(workTo) => {
            onChange({ ...plan, workTo });
          }}
          error={fieldError(error, 'workTo')}
        />
      </div>
      <p className={styles.helper}>
        The guard lets them in only between these hours. They can leave at any time.
      </p>
      <RadioField
        legend="How long"
        name="months"
        look="tabs"
        choices={MONTHS.map((months) => ({
          value: String(months),
          label: months === 1 ? '1 month' : `${String(months)} months`,
        }))}
        picked={String(plan.months)}
        onPick={(months) => {
          onChange({ ...plan, months: Number(months) });
        }}
        error={fieldError(error, 'months')}
      />
    </>
  );
}
