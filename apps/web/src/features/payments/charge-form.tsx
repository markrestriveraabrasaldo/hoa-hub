import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { formatDay } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './payments.module.css';
import { addCharge, type NewCharge } from './payments-api.ts';

const FIELDS = ['description', 'amount', 'dueOn'];

interface ChargeFormProps {
  /** The lot to charge. `null` charges every lot. */
  readonly lot: { readonly id: number; readonly name: string } | null;
}

/** Adds a one-off charge. It asks first, because a charge cannot be taken back. */
export function ChargeForm({ lot }: ChargeFormProps) {
  const queryClient = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState<NewCharge | null>(null);
  const add = useMutation({
    mutationFn: addCharge,
    onSuccess: async () => {
      form.current?.reset();
      await Promise.all(
        ['bills', 'lot-balances', 'audit-trail'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onSettled: () => {
      setAsking(null);
    },
  });
  const warning = generalError(add.error, FIELDS);
  const whom = lot === null ? 'every lot' : lot.name;

  return (
    <Sheet title={lot === null ? 'Charge every lot' : 'Add a charge'}>
      <form
        ref={form}
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const typed = new FormData(event.currentTarget);
          const charge = {
            lotId: lot?.id ?? null,
            description: textOf(typed, 'description').trim(),
            amount: textOf(typed, 'amount').trim(),
            dueOn: textOf(typed, 'dueOn'),
          };
          add.reset();
          // With an empty field there is nothing to ask about. The backend says what is missing.
          if (charge.description === '' || charge.amount === '' || charge.dueOn === '') {
            add.mutate(charge);
          } else {
            setAsking(charge);
          }
        }}
      >
        <TextField
          label="Description"
          name="description"
          type="text"
          autoComplete="off"
          placeholder={lot === null ? 'e.g. Road repair' : 'e.g. Penalty'}
          error={fieldError(add.error, 'description')}
        />
        <TextField
          label="Amount"
          name="amount"
          type="amount"
          autoComplete="off"
          placeholder="e.g. 500.00"
          error={fieldError(add.error, 'amount')}
        />
        <TextField
          label="Due date"
          name="dueOn"
          type="date"
          autoComplete="off"
          error={fieldError(add.error, 'dueOn')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        {add.isSuccess ? <Confirmation>{doneText(add.data.lots, lot?.name)}</Confirmation> : null}
        {asking === null ? (
          <Button busy={add.isPending}>Add charge</Button>
        ) : (
          <AskFirst
            question={`Charge ${whom} ${asking.amount} for ${asking.description}, due ${formatDay(asking.dueOn)}? You can’t remove a charge later.`}
            yes="Yes, charge"
            busy={add.isPending}
            onYes={() => {
              add.mutate(asking);
            }}
            onNo={() => {
              setAsking(null);
            }}
          />
        )}
      </form>
    </Sheet>
  );
}

function doneText(lots: number, lotName: string | undefined): string {
  if (lotName !== undefined) {
    return `The charge is on the bills of ${lotName}.`;
  }
  return `The charge is on the bills of ${String(lots)} ${lots === 1 ? 'lot' : 'lots'}.`;
}
