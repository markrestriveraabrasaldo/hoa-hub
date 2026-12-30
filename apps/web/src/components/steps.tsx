import styles from './steps.module.css';

/** How far a form in parts is: a line for each part, the name of this one and the count. */
export function Steps({ names, at }: { readonly names: readonly string[]; readonly at: number }) {
  return (
    <div className={styles.steps}>
      <p className={styles.words}>
        <b>{names[at]}</b>{' '}
        <span>
          Step {at + 1} of {names.length}
        </span>
      </p>
      <div aria-hidden="true" className={styles.lines}>
        {names.map((name, index) => (
          <span key={name} className={index <= at ? styles.done : undefined} />
        ))}
      </div>
    </div>
  );
}
