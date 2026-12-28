import { ticketTimes } from './pass-times.ts';
import { statusOf, typeName } from './pass-words.ts';
import type { PassDetails } from './passes-api.ts';
import styles from './passes.module.css';

/** The pass as a paper ticket: who comes and when, then the code for the gate below the perforation. */
export function Ticket({ pass }: { readonly pass: PassDetails }) {
  const { backupCode, people } = pass;
  const { look, word } = statusOf(pass);
  const isOpen = pass.status === 'active' || pass.status === 'waiting_approval';
  return (
    <section aria-label="Gate pass" className={styles.ticket}>
      <div className={styles.front}>
        <p className={styles.head}>
          <span>Gate pass</span> <span>{pass.hoaName}</span>
        </p>
        <h2 className={styles.visitor}>
          {people === 1 ? pass.visitorName : `${pass.visitorName} + ${String(people - 1)}`}
        </h2>
        <p className={styles.going}>
          {typeName(pass)} · going to {pass.lotName}
        </p>
        <dl className={styles.fields}>
          {[...ticketTimes(pass), { label: 'People', value: String(people) }].map(
            ({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
          )}
        </dl>
      </div>
      <div className={styles.back}>
        {backupCode === null ? (
          <p className={styles.helper}>
            {isOpen
              ? 'Only the person who made this pass can see its code.'
              : 'This pass can’t be used any more.'}
          </p>
        ) : (
          <div>
            <p className={styles.codeLabel}>Backup code</p>
            <p className={styles.code}>{`${backupCode.slice(0, 4)} ${backupCode.slice(4)}`}</p>
          </div>
        )}
        <span className={`${styles.stamp} ${styles[look]}`}>{word}</span>
      </div>
    </section>
  );
}
