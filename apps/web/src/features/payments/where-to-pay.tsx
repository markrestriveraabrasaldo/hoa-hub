import { useMutation } from '@tanstack/react-query';
import { Sheet } from '../../components/desk.tsx';
import { Warning } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { payLines, toCopy } from './pay-to.ts';
import styles from './where-to-pay.module.css';

/** What the HOA wrote about where to pay, with a button to copy each number. */
export function WhereToPay({
  hoaName,
  details,
}: {
  readonly hoaName: string;
  readonly details: string;
}) {
  const copy = useMutation({
    mutationFn: (number: string) => navigator.clipboard.writeText(toCopy(number)),
  });
  return (
    <Sheet title={`1. Pay ${hoaName} outside the app`}>
      <div className={styles.lines}>
        {payLines(details).map(({ text, number }, index) => {
          const key = `${String(index)} ${text}`;
          if (number === undefined) {
            return <p key={key}>{text}</p>;
          }
          const isCopied = copy.isSuccess && copy.variables === number;
          return (
            <div key={key} className={styles.number}>
              <p>
                {text === '' ? null : <span>{text}</span>}
                <b>{number}</b>
              </p>
              <button
                type="button"
                aria-label={`Copy ${number}`}
                className={isCopied ? styles.copied : undefined}
                onClick={() => {
                  copy.mutate(number);
                }}
              >
                <TabIcon name={isCopied ? 'tick' : 'copy'} />
                {isCopied ? 'Copied' : 'Copy'}
              </button>
            </div>
          );
        })}
        <output className={styles.unseen}>
          {copy.isSuccess ? `${copy.variables} is copied.` : ''}
        </output>
        {copy.isError ? (
          <Warning>The number could not be copied. Select it and copy it yourself.</Warning>
        ) : null}
      </div>
    </Sheet>
  );
}
