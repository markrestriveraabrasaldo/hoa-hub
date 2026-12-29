import { Leaders } from '../../components/rows.tsx';
import { dayAndTime, timesText } from './pass-times.ts';
import { typeName } from './pass-words.ts';
import type { Scan } from './scans-api.ts';
import styles from './scan.module.css';

const EITHER = new Intl.ListFormat('en', { type: 'disjunction' });

const WORDS: Record<Scan['result'], string> = {
  valid: 'Valid',
  not_yet_valid: 'Not yet valid',
  expired: 'Expired',
  cancelled: 'Cancelled',
  not_approved: 'Not approved',
  already_used: 'Already used',
  checked_in_elsewhere: 'Already checked in',
  wrong_gate: 'Wrong gate',
  not_found: 'Pass not found',
};

const at = ({ pass }: Scan, which: 'startsAt' | 'endsAt'): string =>
  pass === null ? '' : dayAndTime(pass[which], pass.timeZone);
/** The one thing more to know, under the stamp. */
const LINES: Record<Scan['result'], (scan: Scan) => string> = {
  valid: (scan) => `Until ${at(scan, 'endsAt')}`,
  not_yet_valid: (scan) => `It starts ${at(scan, 'startsAt')}.`,
  expired: (scan) => `It ended ${at(scan, 'endsAt')}.`,
  cancelled: () => 'This pass can’t be used any more.',
  not_approved: () => 'An admin has not approved this pass.',
  already_used: () => 'A visitor already came in with this pass.',
  checked_in_elsewhere: ({ otherGates }) => `At ${otherGates.join(', ')}.`,
  wrong_gate: ({ otherGates }) =>
    otherGates.length === 0
      ? 'No gate lets visitors in for this lot yet. Ask your admin.'
      : `Use ${EITHER.format(otherGates)}.`,
  not_found: () => 'Check the code, or call the resident.',
};

/** The answer to a scan, with what the guard has to know about the visit. */
export function ScanResult({ scan }: { readonly scan: Scan }) {
  const { result, pass } = scan;
  return (
    <>
      <BigStamp isGood={result === 'valid'} line={LINES[result](scan)}>
        {WORDS[result]}
      </BigStamp>
      {pass === null ? null : (
        <section aria-label="Pass" className={styles.details}>
          <Leaders
            items={[
              { label: 'Visitor', value: pass.visitorName },
              {
                label: 'Purpose',
                value: pass.note === null ? typeName(pass) : `${typeName(pass)} · ${pass.note}`,
              },
              { label: 'People', value: String(pass.people) },
              ...(pass.plateNumber === null ? [] : [{ label: 'Plate', value: pass.plateNumber }]),
              { label: 'Going to', value: `${pass.hoaName} · ${pass.lotName}` },
              { label: 'Time', value: timesText(pass) },
            ]}
          />
        </section>
      )}
    </>
  );
}

/** One large stamp, to be read from an arm's length, and a line under it. */
export function BigStamp({
  isGood,
  line,
  children,
}: {
  readonly isGood: boolean;
  readonly line: string;
  readonly children: string;
}) {
  return (
    <section aria-label="Result" className={styles.result}>
      <output className={`${styles.stamp} ${isGood ? styles.good : styles.bad}`}>{children}</output>
      <p className={styles.line}>{line}</p>
    </section>
  );
}
