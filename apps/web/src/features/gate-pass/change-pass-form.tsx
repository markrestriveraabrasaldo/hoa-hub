import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { DateSpanField } from '../../components/date-span-field.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { PeopleField } from '../../components/people-field.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { wallClock } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { otherTimeZone } from './pass-times.ts';
import { longestDays, MAX_PEOPLE } from './pass-words.ts';
import { changePass, type PassChange, type PassDetails } from './passes-api.ts';
import styles from './passes.module.css';

const FIELDS = ['startsAt', 'endsAt', 'people', 'note'];

interface ChangePassFormProps {
  readonly pass: PassDetails;
  readonly onDone: () => void;
}

/** The times, the number of people and the note of a pass. After check-in, only more people. */
export function ChangePassForm({ pass, onDone }: ChangePassFormProps) {
  const queryClient = useQueryClient();
  const [openedAt] = useState(() => new Date());
  // What the form started from. Only what differs from it is sent, so a form
  // left open does not undo what somebody else changed in the meantime.
  const [before] = useState(() => ({
    startsAt: wallClock(new Date(pass.startsAt), pass.timeZone),
    endsAt: wallClock(new Date(pass.endsAt), pass.timeZone),
    people: pass.people,
    note: pass.note ?? '',
  }));
  const [times, setTimes] = useState({ start: before.startsAt, end: before.endsAt });
  const today = wallClock(openedAt, pass.timeZone).slice(0, 10);
  const sayDone = useSayDone();
  const save = useMutation({
    mutationFn: async (change: PassChange) => {
      if (Object.keys(change).length > 0) {
        await changePass(pass.id, change);
      }
      await queryClient.invalidateQueries({ queryKey: ['passes'] });
    },
    onSuccess: () => {
      sayDone('Your changes are saved.');
      onDone();
    },
  });
  const { error } = save;
  const warning = generalError(error, FIELDS);
  const zone = otherTimeZone(openedAt, pass.timeZone);
  const isOpen = pass.changes === 'all';
  // Only a member sees no name of who made it. The times an admin picks need no approval.
  const asksAgain = pass.isApproved && pass.createdBy === null;

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const people = Number(textOf(form, 'people'));
        save.mutate({
          ...(people === before.people ? {} : { people }),
          ...(isOpen ? changedTexts(form, before) : {}),
        });
      }}
    >
      {isOpen ? (
        <>
          <DateSpanField
            start={{ label: 'Starts', name: 'startsAt', error: fieldError(error, 'startsAt') }}
            end={{ label: 'Ends', name: 'endsAt', error: fieldError(error, 'endsAt') }}
            value={times}
            onChange={setTimes}
            today={today}
            startTime={before.startsAt.slice(11)}
            // It may have started already.
            first={before.startsAt.slice(0, 10) < today ? before.startsAt.slice(0, 10) : today}
            days={longestDays(pass.multiDay)}
          />
          {zone === undefined ? null : <p className={styles.helper}>{`Times are in ${zone}.`}</p>}
          {asksAgain ? (
            <p className={styles.helper}>
              With other times, your HOA Admin has to approve this pass again.
            </p>
          ) : null}
        </>
      ) : null}
      <PeopleField
        label="Number of people"
        name="people"
        hint={isOpen ? 'Guards check an ID for each one' : 'After check-in you can only add people'}
        initial={before.people}
        {...(isOpen ? {} : { least: before.people })}
        most={MAX_PEOPLE}
        error={fieldError(error, 'people')}
      />
      {isOpen ? (
        <TextField
          label="Note (optional)"
          name="note"
          type="text"
          autoComplete="off"
          maxLength={200}
          defaultValue={before.note}
          error={fieldError(error, 'note')}
        />
      ) : null}
      {warning === null ? null : <Warning>{warning}</Warning>}
      <div className={styles.pair}>
        <Button busy={save.isPending}>Save</Button>
        <Button kind="secondary" onPress={onDone}>
          Back
        </Button>
      </div>
    </form>
  );
}

type Texts = Pick<Required<PassChange>, 'startsAt' | 'endsAt' | 'note'>;

function changedTexts(form: FormData, before: Texts): Partial<Texts> {
  const startsAt = textOf(form, 'startsAt');
  const endsAt = textOf(form, 'endsAt');
  const note = textOf(form, 'note');
  return {
    ...(startsAt === before.startsAt ? {} : { startsAt }),
    ...(endsAt === before.endsAt ? {} : { endsAt }),
    ...(note === before.note ? {} : { note }),
  };
}
