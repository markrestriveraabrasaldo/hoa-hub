import { Initials } from '../../components/id-card.tsx';
import { sinceText, timeAgo } from '../../lib/dates.ts';
import type { AdminGate, OnDuty } from './gates-api.ts';
import styles from './on-duty.module.css';

/** When the list was loaded, and the time zone of its times. */
export interface Clock {
  readonly now: Date;
  readonly timeZone: string;
}

/** Who is on duty at a gate now. A guard can go home without saying so, which the last use shows. */
export function OnDutyNow({
  onDuty,
  clock: { now, timeZone },
}: {
  readonly onDuty: readonly OnDuty[];
  readonly clock: Clock;
}) {
  if (onDuty.length === 0) {
    return (
      <div className={`${styles.duty} ${styles.nobody}`}>
        <div>
          <p className={styles.who}>Nobody is on duty</p>
          <p className={styles.line}>No guard has picked this gate</p>
        </div>
      </div>
    );
  }
  return onDuty.map(({ id, name, since, lastUsedAt }) => (
    <div key={id} className={styles.duty}>
      <Initials name={name} isHere />
      <div>
        <p className={styles.who}>{name} is on duty</p>
        <p className={styles.line}>Since {sinceText(since, now, timeZone)}</p>
        <p className={styles.line}>Last used the app {timeAgo(lastUsedAt, now)}</p>
      </div>
    </div>
  ));
}

/** Everyone who works at a gate, and where they are now. */
export function WorksHere({
  gate,
  gates,
}: {
  readonly gate: AdminGate;
  /** Every gate that is known, to find a guard who is at another one. */
  readonly gates: readonly AdminGate[];
}) {
  const whereIs = (guardId: number): string => {
    const at = gates.filter(({ onDuty }) => onDuty.some(({ id }) => id === guardId));
    return at.some(({ id }) => id === gate.id)
      ? 'On duty'
      : at[0] === undefined
        ? 'Not here now'
        : `At ${at[0].name}`;
  };
  return (
    <ul aria-label={`Who works at ${gate.name}`} className={styles.guards}>
      {gate.guards.map(({ id, name }) => (
        <li key={id}>
          <span>{name}</span> <span className={styles.where}>{whereIs(id)}</span>
        </li>
      ))}
    </ul>
  );
}
