import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { AREAS_KEY } from './area-api.ts';
import styles from './auth.module.css';

interface NewAreaProps {
  readonly label: string;
  readonly placeholder: string;
  readonly hint?: string | undefined;
  /** What to do after this one, said when it is created. */
  readonly next?: string;
  readonly yes: string;
  readonly save: (input: { name: string; estateId: number | null }) => Promise<void>;
  readonly onDone: () => void;
  /** For a village: the estates it can be in. */
  readonly estates?: readonly { readonly id: number; readonly name: string }[];
}

/** Names a new estate, village or phase. */
export function NewArea({
  label,
  placeholder,
  hint,
  next,
  yes,
  save,
  onDone,
  estates,
}: NewAreaProps) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const create = useMutation({
    mutationFn: save,
    onSuccess: async (_, { name }) => {
      await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
      sayDone(`${name.trim()} is created.${next === undefined ? '' : ` ${next}`}`);
      onDone();
    },
  });
  const warning = generalError(create.error, ['name', 'estateId']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const picked = textOf(form, 'estateId');
        create.mutate({
          name: textOf(form, 'name'),
          estateId: picked === '' ? null : Number(picked),
        });
      }}
    >
      {estates === undefined ? null : (
        <ChoiceField
          label="Estate"
          name="estateId"
          choices={[
            { value: '', label: 'No estate' },
            ...estates.map(({ id, name }) => ({ value: String(id), label: name })),
          ]}
          error={fieldError(create.error, 'estateId')}
        />
      )}
      <TextField
        label={label}
        name="name"
        type="text"
        autoComplete="off"
        placeholder={placeholder}
        {...(hint === undefined ? {} : { hint })}
        error={fieldError(create.error, 'name')}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <FormButtons yes={yes} busy={create.isPending} onCancel={onDone} />
    </form>
  );
}

/** The two answers under a form. */
export function FormButtons({
  yes,
  busy,
  onCancel,
}: {
  readonly yes: string;
  readonly busy: boolean;
  readonly onCancel: () => void;
}): ReactNode {
  return (
    <div className={styles.choices}>
      <Button busy={busy}>{yes}</Button>
      <Button kind="secondary" onPress={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
