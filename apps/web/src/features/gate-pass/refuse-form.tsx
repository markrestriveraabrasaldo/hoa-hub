import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Columns, Paper } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { fieldError, textOf } from '../../lib/form.ts';
import styles from './gate-pass.module.css';
import { notSavedText } from './gate-problems.ts';
import { typeName } from './pass-words.ts';
import { Facts, visitorsOf } from './scan-result.tsx';
import scanStyles from './scan.module.css';
import { REFUSAL_REASONS, type Refusal, type Scan, sendRefusal } from './scans-api.ts';

/** The guard says why they send the visitor away. The resident gets to read it. */
export function RefuseForm({
  code,
  pass,
  onDone,
  onBack,
}: {
  /** What was scanned or typed. */
  readonly code: string;
  readonly pass: NonNullable<Scan['pass']>;
  readonly onDone: (refusal: Refusal) => void;
  readonly onBack: () => void;
}) {
  const [requestKey] = useState(() => crypto.randomUUID());
  const [picked, setPicked] = useState<Refusal['reason']>();
  const refuse = useMutation({
    mutationFn: sendRefusal,
    networkMode: 'always',
    gcTime: 0,
    onSuccess: onDone,
  });
  const noteError = fieldError(refuse.error, 'note');

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (picked !== undefined) {
          const note = textOf(new FormData(event.currentTarget), 'note');
          refuse.mutate({ code, requestKey, reason: picked, note });
        }
      }}
    >
      <Columns
        first={
          <section aria-label="Pass" className={scanStyles.details}>
            <h2 className={scanStyles.visitor}>{visitorsOf(pass)}</h2>
            <Facts
              items={[
                { label: 'Going to', value: `${pass.lotName}, ${pass.hoaName}` },
                { label: 'Purpose', value: typeName(pass) },
              ]}
            />
          </section>
        }
      >
        <Paper>
          <RadioField
            legend="Why can’t they come in?"
            name="reason"
            look="chips"
            choices={REFUSAL_REASONS}
            picked={picked}
            onPick={(value) => {
              setPicked(REFUSAL_REASONS.find((reason) => reason.value === value)?.value);
            }}
          />
          {picked === 'other' ? (
            <TextArea
              label="What happened?"
              name="note"
              maxLength={200}
              hint="The resident reads this. Leave out ID numbers."
              error={noteError}
            />
          ) : null}
          {refuse.isError && noteError === undefined ? (
            <Warning>{notSavedText(refuse.error)}</Warning>
          ) : null}
          <ActionArea>
            <Button kind="destructive" isOff={picked === undefined} busy={refuse.isPending}>
              {picked === undefined ? 'Pick a reason first' : 'Refuse entry'}
            </Button>
            <Button kind="secondary" onPress={onBack}>
              Go back
            </Button>
          </ActionArea>
        </Paper>
      </Columns>
    </form>
  );
}
