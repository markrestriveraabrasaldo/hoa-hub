import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { PeopleField } from '../../components/people-field.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { nextQuarter, otherTimeZone } from './pass-times.ts';
import { approvalText, TYPES } from './pass-words.ts';
import { createPass, fetchPassForm, type PassForm } from './passes-api.ts';
import styles from './passes.module.css';

const FIELDS = ['visitorName', 'type', 'note', 'people', 'plateNumber', 'startsAt', 'endsAt'];
const MAX_PEOPLE = 20;
const VISITS = [
  { value: 'one', label: 'One visit' },
  { value: 'multi', label: 'Multi-day (up to 7)' },
];

/** A member's form for a visitor to their own lot. */
export function NewPassPage() {
  const about = useQuery({
    queryKey: ['pass-form'],
    queryFn: ({ signal }) => fetchPassForm(signal),
  });
  return (
    <Screen
      title="New gate pass"
      kicker={about.data === undefined ? undefined : `For ${about.data.lot.name}`}
      backTo="/passes"
    >
      <Loaded query={about}>{(loaded) => <Form about={loaded} />}</Loaded>
    </Screen>
  );
}

function Form({ about: { lot, timeZone, needsApproval } }: { readonly about: PassForm }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [openedAt] = useState(() => new Date());
  const creating = useMutation({
    mutationFn: async (form: FormData) => {
      const { id } = await createPass(lot.id, {
        visitorName: textOf(form, 'visitorName'),
        type: textOf(form, 'type'),
        note: textOf(form, 'note'),
        people: Number(textOf(form, 'people')),
        plateNumber: textOf(form, 'plateNumber'),
        multiDay: textOf(form, 'visit') === 'multi',
        startsAt: textOf(form, 'startsAt'),
        endsAt: textOf(form, 'endsAt'),
      });
      await queryClient.invalidateQueries({ queryKey: ['passes'] });
      await navigate(`/passes/${String(id)}`, { replace: true });
    },
  });
  const { error } = creating;
  const warning = generalError(error, FIELDS);
  const zone = otherTimeZone(openedAt, timeZone);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        creating.mutate(new FormData(event.currentTarget));
      }}
    >
      <TextField
        label="Visitor’s name"
        name="visitorName"
        type="text"
        autoComplete="off"
        maxLength={100}
        placeholder="As it appears on their ID"
        error={fieldError(error, 'visitorName')}
      />
      <div className={styles.type}>
        <RadioField
          legend="Type"
          name="type"
          look="pills"
          choices={TYPES}
          initial="guest"
          error={fieldError(error, 'type')}
        />
        <p className={styles.helper}>{approvalText(needsApproval)}</p>
      </div>
      <TextField
        label="Note (optional)"
        name="note"
        type="text"
        autoComplete="off"
        maxLength={200}
        placeholder="e.g. Birthday visit"
        error={fieldError(error, 'note')}
      />
      <PeopleField
        label="Number of people"
        name="people"
        hint="Guards check an ID for each one"
        initial={1}
        most={MAX_PEOPLE}
        error={fieldError(error, 'people')}
      />
      <TextField
        label="Plate number (optional)"
        name="plateNumber"
        type="text"
        autoComplete="off"
        placeholder="ABC 1234"
        error={fieldError(error, 'plateNumber')}
      />
      <RadioField legend="Visit" name="visit" look="tabs" choices={VISITS} initial="one" />
      <TextField
        label="Starts"
        name="startsAt"
        type="datetime-local"
        autoComplete="off"
        defaultValue={nextQuarter(openedAt, timeZone)}
        error={fieldError(error, 'startsAt')}
      />
      <TextField
        label="Ends"
        name="endsAt"
        type="datetime-local"
        autoComplete="off"
        error={fieldError(error, 'endsAt')}
      />
      {zone === undefined ? null : <p className={styles.helper}>{`Times are in ${zone}.`}</p>}
      <ActionArea>
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button busy={creating.isPending}>Create pass</Button>
      </ActionArea>
    </form>
  );
}
