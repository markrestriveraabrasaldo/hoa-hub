import styles from './leaf.module.css';

const MONTH = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

/** A day, such as `2026-12-15`, as a leaf of a tear-off calendar. */
export function Leaf({ day, isLate = false }: { readonly day: string; readonly isLate?: boolean }) {
  return (
    <span className={isLate ? `${styles.leaf} ${styles.late}` : styles.leaf}>
      <i>{MONTH.format(new Date(day))}</i> <b>{Number(day.slice(8))}</b>
    </span>
  );
}
