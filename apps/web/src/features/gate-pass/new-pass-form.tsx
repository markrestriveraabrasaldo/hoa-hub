import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DateSpanField } from '../../components/date-span-field.tsx';
import { PeopleField } from '../../components/people-field.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Columns } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { Steps } from '../../components/steps.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fitEnd, type Span } from '../../lib/calendar.ts';
import { wallClock } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { nextQuarter, otherTimeZone } from './pass-times.ts';
import { approvalText, longestDays, MAX_PEOPLE, TYPES } from './pass-words.ts';
import { createPass, type PassForm, type PassType } from './passes-api.ts';
import styles from './passes.module.css';
import { DraftTicket } from './ticket.tsx';

const STEPS = ['The visitor', 'The visit', 'Anything else'];
/** The fields of each step, to go back to the one with a problem. */
const FIELDS = [
  ['visitorName', 'type', 'people'],
  ['startsAt', 'endsAt'],
  ['plateNumber', 'note'],
];
const LAST = STEPS.length - 1;
const VISITS = [
  { value: 'one', label: 'One visit' },
  { value: 'multi', label: 'Multi-day (up to 7)' },
];

interface NewPassFormProps {
  readonly about: PassForm;
  /** Where the pages of one pass are, which the new pass opens at. */
  readonly detailsAt: '/passes' | '/gate-passes';
}

/** A pass for a visitor to one lot, in three steps, with the ticket filling in above them. */
export function NewPassForm({
  about: { lot, timeZone, needsApproval },
  detailsAt,
}: NewPassFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [openedAt] = useState(() => new Date());
  const [step, setStep] = useState(0);
  const [visitor, setVisitor] = useState('');
  const [hasNoName, setHasNoName] = useState(false);
  const [type, setType] = useState<PassType>('guest');
  const [people, setPeople] = useState(1);
  const [visit, setVisit] = useState('one');
  const [times, setTimes] = useState<Span>(() => ({
    start: nextQuarter(openedAt, timeZone),
    end: '',
  }));
  const parts = useRef<HTMLDivElement>(null);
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
    onError: (problem) => {
      const wrong = FIELDS.findIndex((fields) =>
        fields.some((field) => fieldError(problem, field) !== undefined),
      );
      if (wrong >= 0) {
        setStep(wrong);
      }
    },
  });
  const { error } = creating;
  const warning = generalError(error, FIELDS.flat());
  const zone = otherTimeZone(openedAt, timeZone);
  const isMine = detailsAt === '/passes';
  const waits = needsApproval.some((kind) => kind === type);
  const hasTimes = times.end !== '' && times.end > times.start;

  const goTo = (next: number) => {
    setStep(next);
    focusStep(parts, next);
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (step === 0 && visitor.trim() === '') {
          setHasNoName(true);
          event.currentTarget.querySelector<HTMLElement>('[name="visitorName"]')?.focus();
        } else if (step < LAST) {
          goTo(step + 1);
        } else {
          creating.mutate(new FormData(event.currentTarget));
        }
      }}
    >
      <Steps names={STEPS} at={step} />
      <Columns
        first={
          <DraftTicket
            visitorName={visitor}
            type={type}
            people={people}
            lotName={lot.name}
            times={times}
          />
        }
      >
        <div ref={parts} className={styles.parts}>
          <Part label={STEPS[0]} isShown={step === 0}>
            <TextField
              label="Visitor’s name"
              name="visitorName"
              type="text"
              autoComplete="off"
              maxLength={100}
              placeholder="As it appears on their ID"
              onType={(text) => {
                setVisitor(text);
                setHasNoName(false);
              }}
              error={
                hasNoName ? 'Enter the name of your visitor.' : fieldError(error, 'visitorName')
              }
            />
            <div className={styles.type}>
              <RadioField
                legend="Type"
                name="type"
                look="tiles"
                choices={TYPES}
                picked={type}
                onPick={(value) => {
                  setType(TYPES.find((choice) => choice.value === value)?.value ?? type);
                }}
                error={fieldError(error, 'type')}
              />
              {waits ? (
                <Note>{`${isMine ? 'Your HOA' : 'An'} Admin has to approve this pass before it starts.`}</Note>
              ) : (
                <p className={styles.helper}>
                  {approvalText(needsApproval, isMine ? 'your admin’s' : 'an admin’s')}
                </p>
              )}
            </div>
            <PeopleField
              label="Number of people"
              name="people"
              hint="Guards check an ID for each one"
              initial={1}
              most={MAX_PEOPLE}
              onChange={setPeople}
              error={fieldError(error, 'people')}
            />
          </Part>
          <Part label={STEPS[1]} isShown={step === 1}>
            <RadioField
              legend="Visit"
              name="visit"
              look="tabs"
              choices={VISITS}
              picked={visit}
              onPick={(next) => {
                setVisit(next);
                setTimes(fitEnd(times, longestDays(next === 'multi')));
              }}
            />
            <DateSpanField
              start={{ label: 'Starts', name: 'startsAt', error: fieldError(error, 'startsAt') }}
              end={{ label: 'Ends', name: 'endsAt', error: fieldError(error, 'endsAt') }}
              value={times}
              onChange={setTimes}
              today={wallClock(openedAt, timeZone).slice(0, 10)}
              startTime={times.start.slice(11)}
              first={wallClock(openedAt, timeZone).slice(0, 10)}
              days={longestDays(visit === 'multi')}
            />
            <p className={styles.helper}>The guard lets them in only between these times.</p>
            {zone === undefined ? null : <p className={styles.helper}>{`Times are in ${zone}.`}</p>}
          </Part>
          <Part label={STEPS[2]} isShown={step === 2}>
            <TextField
              label="Plate number (optional)"
              name="plateNumber"
              type="text"
              autoComplete="off"
              placeholder="ABC 1234"
              error={fieldError(error, 'plateNumber')}
            />
            <TextField
              label="Note (optional)"
              name="note"
              type="text"
              autoComplete="off"
              maxLength={200}
              placeholder="e.g. Birthday visit"
              error={fieldError(error, 'note')}
            />
          </Part>
        </div>
        <ActionArea>
          {warning === null ? null : <Warning>{warning}</Warning>}
          <div className={step === 0 ? undefined : styles.steps}>
            {step === 0 ? null : (
              <Button
                kind="secondary"
                onPress={() => {
                  goTo(step - 1);
                }}
              >
                Back
              </Button>
            )}
            {step === 1 && !hasTimes ? (
              <Button isOff>Pick when it ends</Button>
            ) : (
              <Button busy={creating.isPending}>{step < LAST ? 'Next' : 'Create pass'}</Button>
            )}
          </div>
        </ActionArea>
      </Columns>
    </form>
  );
}

/** One step. The others stay in the form, so that they are sent and nothing typed is lost. */
function Part({
  label,
  isShown,
  children,
}: {
  readonly label: string | undefined;
  readonly isShown: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section aria-label={label} tabIndex={-1} hidden={!isShown} className={styles.part}>
      {children}
    </section>
  );
}

/** The button that was pressed can be gone, so the keyboard goes to the new step. */
function focusStep(parts: RefObject<HTMLDivElement | null>, step: number): void {
  requestAnimationFrame(() => {
    const part = parts.current?.children[step];
    if (part instanceof HTMLElement) {
      part.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
  });
}
