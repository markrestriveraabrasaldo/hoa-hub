import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet, Sheets } from '../../components/desk.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { Statement } from '../../components/statement.tsx';
import { DateField } from '../../components/date-field.tsx';
import { TextField } from '../../components/text-field.tsx';
import { formatDay } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { centavosIn, formatAmount } from '../../lib/money.ts';
import styles from './payments.module.css';
import { addCharge, type NewCharge } from './payments-api.ts';

const FIELDS = ['description', 'amount', 'dueOn'];

interface ChargeFormProps {
  /** The lot to charge. `null` charges every lot. */
  readonly lot: { readonly id: number; readonly name: string } | null;
  /** For the preview of a charge to every lot. `null` while it is not known. */
  readonly currency?: string | null;
}

const NOTHING = { description: '', amount: '', dueOn: '' };

/** Adds a one-off charge. It asks first, because a charge cannot be taken back. */
export function ChargeForm({ lot, currency = null }: ChargeFormProps) {
  const queryClient = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState<NewCharge | null>(null);
  const [typed, setTyped] = useState(NOTHING);
  const add = useMutation({
    mutationFn: addCharge,
    onSuccess: async () => {
      form.current?.reset();
      setTyped(NOTHING);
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

  const sheet = (
    <Sheet title={lot === null ? 'Charge every lot' : 'Add a charge'}>
      <form
        ref={form}
        className={styles.form}
        noValidate
        onChange={(event) => {
          setTyped(typedIn(event.currentTarget));
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const charge = { lotId: lot?.id ?? null, ...typedIn(event.currentTarget) };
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
        <DateField
          label="Due date"
          name="dueOn"
          onPick={(dueOn) => {
            setTyped((last) => ({ ...last, dueOn }));
          }}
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
  if (lot !== null) {
    return sheet;
  }
  const centavos = centavosIn(typed.amount);
  return (
    <Sheets>
      {sheet}
      <Statement
        title="What each lot gets"
        name={typed.description === '' ? 'New charge' : typed.description}
        lines={[{ label: 'Due', amount: typed.dueOn === '' ? '–' : formatDay(typed.dueOn) }]}
        total={{
          label: 'To pay',
          amount: centavos === null || currency === null ? '–' : formatAmount(centavos, currency),
        }}
      />
    </Sheets>
  );
}

function typedIn(form: HTMLFormElement) {
  const typed = new FormData(form);
  return {
    description: textOf(typed, 'description').trim(),
    amount: textOf(typed, 'amount').trim(),
    dueOn: textOf(typed, 'dueOn'),
  };
}

function doneText(lots: number, lotName: string | undefined): string {
  if (lotName !== undefined) {
    return `The charge is on the bills of ${lotName}.`;
  }
  return `The charge is on the bills of ${String(lots)} ${lots === 1 ? 'lot' : 'lots'}.`;
}
