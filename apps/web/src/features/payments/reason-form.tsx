import { Button } from '../../components/button.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './payments.module.css';

interface ReasonFormProps {
  readonly sendWord: string;
  readonly hint: string;
  readonly busy: boolean;
  readonly error: Error | null;
  readonly onSend: (reason: string) => void;
  readonly onBack: () => void;
}

/** Asks why, before something that the members of a lot will want explained. */
export function ReasonForm({ sendWord, hint, busy, error, onSend, onBack }: ReasonFormProps) {
  const warning = generalError(error, ['reason']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSend(textOf(new FormData(event.currentTarget), 'reason'));
      }}
    >
      <TextArea label="Reason" name="reason" hint={hint} error={fieldError(error, 'reason')} />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <div className={styles.pair}>
        <Button kind="destructive" busy={busy}>
          {sendWord}
        </Button>
        <Button kind="secondary" onPress={onBack}>
          Go back
        </Button>
      </div>
    </form>
  );
}
