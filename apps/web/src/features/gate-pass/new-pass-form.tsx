import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { PeopleField } from '../../components/people-field.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Columns } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { nextQuarter, otherTimeZone } from './pass-times.ts';
import { approvalText, MAX_PEOPLE, TYPES } from './pass-words.ts';
import { createPass, type PassForm } from './passes-api.ts';
import styles from './passes.module.css';

const FIELDS = ['visitorName', 'type', 'note', 'people', 'plateNumber', 'startsAt', 'endsAt'];
const VISITS = [
  { value: 'one', label: 'One visit' },
  { value: 'multi', label: 'Multi-day (up to 7)' },
];

interface NewPassFormProps {
  readonly about: PassForm;
  /** Where the pages of one pass are, which the new pass opens at. */
  readonly detailsAt: '/passes' | '/gate-passes';
}

/** A pass for a visitor to one lot. */
export function NewPassForm({
  about: { lot, timeZone, needsApproval },
  detailsAt,
}: NewPassFormProps) {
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
      await navigate(`${detailsAt}/${String(id)}`, { replace: true, state: { isNew: true } });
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
      <Columns
        first={
          <>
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
              <p className={styles.helper}>
                {approvalText(
                  needsApproval,
                  detailsAt === '/passes' ? 'your admin’s' : 'an admin’s',
                )}
              </p>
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
          </>
        }
      >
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
      </Columns>
    </form>
  );
}
