import styles from './arrow.module.css';

const SHAPES = {
  back: { head: 'M14 5l-7 7 7 7', line: 'M7 12h13' },
  on: { head: 'M10 5l7 7-7 7', line: 'M4 12h13' },
};

/**
 * Beside words that lead to another page: `back` before them, `on` after them.
 * It grows a line when what it is in sets `--arrow-grown` to 1.
 */
export function Arrow({ points }: { readonly points: keyof typeof SHAPES }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      className={`${styles.arrow} ${styles[points]}`}
    >
      <path className={styles.line} d={SHAPES[points].line} />
      <path className={styles.head} d={SHAPES[points].head} />
    </svg>
  );
}
