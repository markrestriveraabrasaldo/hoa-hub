import styles from './arrow.module.css';

const SHAPES = { back: 'M15 5l-7 7 7 7', on: 'M9 5l7 7-7 7' };

/** Beside words that lead to another page: `back` before them, `on` after them. */
export function Arrow({ points }: { readonly points: keyof typeof SHAPES }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" className={styles.arrow}>
      <path d={SHAPES[points]} />
    </svg>
  );
}
