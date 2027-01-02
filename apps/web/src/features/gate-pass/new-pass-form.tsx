import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DateSpanField } from '../../components/date-span-field.tsx';
import { focusStep, FormPart, FormParts, StepButtons } from '../../components/form-part.tsx';
import { PeopleField } from '../../components/people-field.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Columns } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { Steps } from '../../components/steps.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fitEnd, type Span } from '../../lib/calendar.ts';
import { wallClock } from '../../lib/dates.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { nextQuarter, otherTimeZone, sameHours, timesText } from './pass-times.ts';
import { approvalText, longestDays, MAX_PEOPLE, TYPES } from './pass-words.ts';
import {
  createPass,
  createStaffPass,
  type PassDetails,
  type PassForm,
  type PassType,
} from './passes-api.ts';
import styles from './passes.module.css';
import { lastDayOf, planOf, StaffDays, USUAL_PLAN } from './staff-days.tsx';
import { DraftTicket } from './ticket.tsx';

const VISITOR_STEPS = ['The visitor', 'The visit', 'Anything else'];
const STAFF_STEPS = ['The person', 'The days'];
/** The fields of each step, to go back to the one with a problem. */
const FIELDS = [
  ['visitorName', 'type', 'people'],
  ['startsAt', 'endsAt', 'workDays', 'workFrom', 'workTo', 'months'],
  ['plateNumber', 'note'],
];
const VISITS = [
  { value: 'one', label: 'One visit' },
  { value: 'multi', label: 'Multi-day (up to 7)' },
];

interface NewPassFormProps {
  readonly about: PassForm;
  /** An old pass to fill the form in from. Only the day is left to pick. */
  readonly from?: PassDetails;
  /** Where the pages of one pass are, which the new pass opens at. */
  readonly detailsAt: '/passes' | '/gate-passes';
}

/** A pass for a visitor to one lot, in three steps, with the ticket filling in above them. */
export function NewPassForm({
  about: { lot, timeZone, needsApproval },
  from,
  detailsAt,
}: NewPassFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [openedAt] = useState(() => new Date());
  const [step, setStep] = useState(from === undefined ? 0 : 1);
  const [visitor, setVisitor] = useState(from?.visitorName ?? '');
  const [hasNoName, setHasNoName] = useState(false);
  const [type, setType] = useState<PassType>(from?.type ?? 'guest');
  const [people, setPeople] = useState(from?.people ?? 1);
  const [visit, setVisit] = useState(from?.multiDay === true ? 'multi' : 'one');
  const [times, setTimes] = useState<Span>(() => ({
    start: from === undefined ? nextQuarter(openedAt, timeZone) : '',
    end: '',
  }));
  const [plan, setPlan] = useState(from === undefined ? USUAL_PLAN : planOf(from));
  const isStaff = type === 'staff';
  const steps = isStaff ? STAFF_STEPS : VISITOR_STEPS;
  const last = steps.length - 1;
  const today = wallClock(openedAt, timeZone).slice(0, 10);
  const parts = useRef<HTMLDivElement>(null);
  const creating = useMutation({
    mutationFn: async (form: FormData) => {
      const visitorName = textOf(form, 'visitorName');
      const { id } = await (isStaff
        ? createStaffPass(lot.id, { visitorName, ...plan })
        : createPass(lot.id, {
            visitorName,
            type: textOf(form, 'type'),
            note: textOf(form, 'note'),
            people: Number(textOf(form, 'people')),
            plateNumber: textOf(form, 'plateNumber'),
            multiDay: textOf(form, 'visit') === 'multi',
            startsAt: textOf(form, 'startsAt'),
            endsAt: textOf(form, 'endsAt'),
          }));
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

  /** The first day that is picked brings the hours of the old pass along. */
  const pickTimes = (next: Span) => {
    setTimes(
      from !== undefined && times.start === '' && next.start !== '' && next.end === ''
        ? sameHours(from, next.start.slice(0, 10), nextQuarter(new Date(), timeZone))
        : next,
    );
  };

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
        } else if (step < last) {
          goTo(step + 1);
        } else {
          creating.mutate(new FormData(event.currentTarget));
        }
      }}
    >
      <Steps names={steps} at={step} />
      <Columns
        first={
          <DraftTicket
            visitorName={visitor}
            type={type}
            people={isStaff ? 1 : people}
            lotName={lot.name}
            times={times}
            work={isStaff ? { ...plan, until: lastDayOf(today, plan.months) } : undefined}
          />
        }
      >
        <FormParts ref={parts}>
          <FormPart label={steps[0]} isShown={step === 0}>
            <TextField
              label="Visitor’s name"
              name="visitorName"
              type="text"
              autoComplete="off"
              maxLength={100}
              placeholder="As it appears on their ID"
              defaultValue={visitor}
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
              {isStaff ? (
                <Note>{`${isMine ? 'Your HOA' : 'An'} Admin approves this pass once. After that it works on every work day.`}</Note>
              ) : waits ? (
                <Note>{`${isMine ? 'Your HOA' : 'An'} Admin has to approve this pass before it starts.`}</Note>
              ) : (
                <p className={styles.helper}>
                  {approvalText(needsApproval, isMine ? 'your admin’s' : 'an admin’s')}
                </p>
              )}
            </div>
            {isStaff ? null : (
              <PeopleField
                label="Number of people"
                name="people"
                hint="Guards check an ID for each one"
                initial={from?.people ?? 1}
                most={MAX_PEOPLE}
                onChange={setPeople}
                error={fieldError(error, 'people')}
              />
            )}
          </FormPart>
          <FormPart label={steps[1]} isShown={step === 1}>
            {from === undefined ? null : (
              <Note>
                <b>Filled in from the pass of {timesText(from)}.</b>{' '}
                {isStaff
                  ? 'Check the days and the hours.'
                  : 'Pick the new day. Everything else can stay.'}
              </Note>
            )}
            {isStaff ? (
              <StaffDays plan={plan} onChange={setPlan} error={error} />
            ) : (
              <>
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
                  start={{
                    label: 'Starts',
                    name: 'startsAt',
                    error: fieldError(error, 'startsAt'),
                  }}
                  end={{ label: 'Ends', name: 'endsAt', error: fieldError(error, 'endsAt') }}
                  value={times}
                  onChange={pickTimes}
                  today={today}
                  startTime={times.start.slice(11) || nextQuarter(openedAt, timeZone).slice(11)}
                  first={today}
                  days={longestDays(visit === 'multi')}
                />
                <p className={styles.helper}>The guard lets them in only between these times.</p>
              </>
            )}
            {zone === undefined ? null : <p className={styles.helper}>{`Times are in ${zone}.`}</p>}
          </FormPart>
          {isStaff ? null : (
            <FormPart label={steps[2]} isShown={step === 2}>
              <TextField
                label="Plate number (optional)"
                name="plateNumber"
                type="text"
                autoComplete="off"
                placeholder="ABC 1234"
                defaultValue={from?.plateNumber ?? ''}
                error={fieldError(error, 'plateNumber')}
              />
              <TextField
                label="Note (optional)"
                name="note"
                type="text"
                autoComplete="off"
                maxLength={200}
                placeholder="e.g. Birthday visit"
                defaultValue={from?.note ?? ''}
                error={fieldError(error, 'note')}
              />
            </FormPart>
          )}
        </FormParts>
        <ActionArea>
          {warning === null ? null : <Warning>{warning}</Warning>}
          {step === 0 ? (
            <Button>Next</Button>
          ) : (
            <StepButtons>
              <Button
                kind="secondary"
                onPress={() => {
                  goTo(step - 1);
                }}
              >
                Back
              </Button>
              {step === 1 && (isStaff ? plan.workDays.length === 0 : !hasTimes) ? (
                <Button isOff>
                  {isStaff
                    ? 'Pick the days'
                    : times.start === ''
                      ? 'Pick the day'
                      : 'Pick when it ends'}
                </Button>
              ) : (
                <Button busy={creating.isPending}>
                  {step < last ? 'Next' : isStaff ? 'Send for approval' : 'Create pass'}
                </Button>
              )}
            </StepButtons>
          )}
        </ActionArea>
      </Columns>
    </form>
  );
}
