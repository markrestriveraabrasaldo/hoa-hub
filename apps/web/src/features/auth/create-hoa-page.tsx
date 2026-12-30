import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { focusStep, FormPart, FormParts, StepButtons } from '../../components/form-part.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { Steps } from '../../components/steps.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { type Area, AREAS_KEY, areaLabel, searchFreeAreas } from './area-api.ts';
import styles from './auth.module.css';
import { createHoa } from './hoa-api.ts';
import { isSearching, SearchPicker } from '../../components/search-picker.tsx';

const STEPS = ['Its name', 'What it looks after', 'Its first admin'];
const LAST = STEPS.length - 1;
/** The one field of each step, by the name the backend knows it by. */
const FIELDS = ['name', 'areaId', 'adminEmail'];

export function CreateHoaPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const [area, setArea] = useState<Area | null>(null);
  const [step, setStep] = useState(0);
  // What is left out of the step, said when someone goes on.
  const [isMissing, setIsMissing] = useState(false);
  const parts = useRef<HTMLDivElement>(null);
  const create = useMutation({
    mutationFn: createHoa,
    onSuccess: async ({ id, emailSent }, { name, adminEmail }) => {
      if (emailSent) {
        sayDone(`${name.trim()} is created. We sent an invite to ${adminEmail.trim()}.`);
      }
      // Its page shows whether the invite went out.
      await navigate(`/hoas/${String(id)}`, { replace: true });
      await queryClient.invalidateQueries({ queryKey: ['hoas'] });
      await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
    },
    onError: (problem) => {
      const wrong = FIELDS.findIndex((field) => fieldError(problem, field) !== undefined);
      if (wrong >= 0) {
        setStep(wrong);
      }
    },
  });
  const warning = generalError(create.error, FIELDS);
  const goTo = (next: number) => {
    setStep(next);
    focusStep(parts, next);
  };

  return (
    <DeskPage
      title="Create an HOA"
      summary="Its name, what it looks after, and who runs it"
      back={{ to: '/hoas', name: 'all HOAs' }}
    >
      <Sheets>
        <Sheet title="New HOA">
          <form
            className={styles.form}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (isSearching()) {
                return;
              }
              const form = new FormData(event.currentTarget);
              const name = textOf(form, 'name');
              if (step < LAST) {
                const isReady = step === 0 ? name.trim() !== '' : area !== null;
                setIsMissing(!isReady);
                if (isReady) {
                  goTo(step + 1);
                } else if (step === 0) {
                  event.currentTarget.querySelector<HTMLElement>('[name="name"]')?.focus();
                }
                return;
              }
              create.mutate({ name, adminEmail: textOf(form, 'adminEmail'), areaId: area?.id });
            }}
          >
            <Steps names={STEPS} at={step} />
            <FormParts ref={parts}>
              <FormPart label={STEPS[0]} isShown={step === 0}>
                <TextField
                  label="HOA name"
                  name="name"
                  type="text"
                  autoComplete="off"
                  placeholder="e.g. Greenfield Village"
                  hint="It gets its own join link for residents."
                  error={
                    isMissing && step === 0
                      ? 'Enter the name of the HOA.'
                      : fieldError(create.error, 'name')
                  }
                />
              </FormPart>
              <FormPart label={STEPS[1]} isShown={step === 1}>
                <SearchPicker
                  searchLabel="Find a village or phase"
                  placeholder="Village, phase or estate"
                  hint="Only areas that belong to no HOA are listed. You can link more later."
                  legend="Village or phase"
                  name="areaId"
                  nouns={['village or phase', 'villages and phases']}
                  queryKey={[...AREAS_KEY, 'free']}
                  find={searchFreeAreas}
                  labelOf={areaLabel}
                  picked={area}
                  onPick={(next) => {
                    setArea(next);
                    setIsMissing(false);
                  }}
                  error={
                    isMissing && step === 1
                      ? 'Pick a village or a phase.'
                      : fieldError(create.error, 'areaId')
                  }
                  whenNone={
                    <>
                      <Note>
                        An HOA needs a village or a phase to look after, and none is free yet.
                        Create a village first, then come back here.
                      </Note>
                      <ButtonLink kind="secondary" to="/estates">
                        Set up estates, villages and phases
                      </ButtonLink>
                    </>
                  }
                />
              </FormPart>
              <FormPart label={STEPS[2]} isShown={step === 2}>
                <TextField
                  label="Email of the first HOA Admin"
                  name="adminEmail"
                  type="email"
                  autoComplete="off"
                  placeholder="admin@example.com"
                  hint="We email them an invite. The link lasts 7 days."
                  error={fieldError(create.error, 'adminEmail')}
                />
              </FormPart>
            </FormParts>
            {warning === null ? null : <Warning>{warning}</Warning>}
            {step === 0 ? (
              <Button>Next</Button>
            ) : (
              <StepButtons>
                <Button
                  kind="secondary"
                  onPress={() => {
                    setIsMissing(false);
                    goTo(step - 1);
                  }}
                >
                  Back
                </Button>
                <Button busy={create.isPending}>
                  {step < LAST ? 'Next' : 'Create HOA and send invite'}
                </Button>
              </StepButtons>
            )}
          </form>
        </Sheet>
      </Sheets>
    </DeskPage>
  );
}
