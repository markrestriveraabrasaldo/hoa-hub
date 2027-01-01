import styles from './switch.module.css';

/** Turns one thing on and off at once, without a form around it. */
export function Switch({
  label,
  isOn,
  busy = false,
  onSwitch,
}: {
  /** What it turns on and off, for a screen reader. */
  readonly label: string;
  readonly isOn: boolean;
  /** The last press is still on its way. */
  readonly busy?: boolean;
  readonly onSwitch: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      aria-disabled={busy}
      className={isOn ? `${styles.switch} ${styles.on}` : styles.switch}
      onClick={() => {
        if (!busy) {
          onSwitch();
        }
      }}
    >
      <span className={styles.word}>{isOn ? 'On' : 'Off'}</span>
      <span className={styles.track} />
    </button>
  );
}
