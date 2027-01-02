import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { focusStep, FormPart, FormParts, StepButtons } from '../../components/form-part.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { SmallPrint } from '../../components/small-print.tsx';
import { Warning } from '../../components/slip.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { Steps } from '../../components/steps.tsx';
import { GoogleButton } from '../../components/google-button.tsx';
import { TextField } from '../../components/text-field.tsx';
import { keepForAfterSignIn } from '../../lib/after-sign-in.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './auth.module.css';
import { googleSignUpMessage } from './google-message.ts';
import type { Lot } from './hoa-api.ts';
import { JoinAnother, joinsWithAccount } from './join-another.tsx';
import { meQuery } from './use-me.ts';
import { LotPicker } from './lot-picker.tsx';
import { LotPlate } from './lot-plan.tsx';
import { isSearching } from '../../components/search-picker.tsx';
import {
  fetchJoinPage,
  type Home,
  RESIDENCY_CHOICES,
  signUp,
  startGoogleSignUp,
} from './member-api.ts';

const STEPS = ['Your home', 'About you', 'How you sign in'];
const LAST = STEPS.length - 1;
/** The fields of each step, by the names the backend knows them by. */
const FIELDS = [
  ['lotId', 'residency'],
  ['name', 'phone'],
  ['email', 'password'],
];

/** Where an HOA's join link leads. */
export function JoinPage() {
  const { joinCode = '' } = useParams();
  const hoa = useQuery({
    queryKey: ['join', joinCode],
    queryFn: ({ signal }) => fetchJoinPage(joinCode, signal),
  });

  // Also an answer that did not come: then it is a sign-up, which tells nobody anything about an account.
  const me = useQuery(meQuery);
  const signedIn = me.error === null ? (me.data ?? null) : null;

  return (
    <Screen title={hoa.data === undefined ? 'Join your HOA' : `Join ${hoa.data.hoaName}`}>
      <Loaded query={hoa}>
        {({ hoaId, hoaName, hasLots }) =>
          me.isPending ? (
            <Waiting />
          ) : joinsWithAccount(signedIn) ? (
            <JoinAnother me={signedIn} joinCode={joinCode} hoaId={hoaId} hoaName={hoaName} />
          ) : hasLots ? (
            <SignUpForm joinCode={joinCode} isSignedIn={signedIn !== null} />
          ) : (
            <>
              <Warning>
                {hoaName} hasn’t set up lots yet, so you cannot sign up. Ask your HOA Admin, then
                open this link again.
              </Warning>
              {signedIn === null ? <SignInInstead joinCode={joinCode} /> : null}
            </>
          )
        }
      </Loaded>
      <SmallPrint inNewTab />
    </Screen>
  );
}

function SignInInstead({ joinCode }: { readonly joinCode: string }) {
  return (
    <Link
      to="/sign-in"
      className={`${styles.link} ${styles.middle}`}
      onClick={() => {
        // Someone with an account in another HOA joins with that one.
        keepForAfterSignIn(`/join/${encodeURIComponent(joinCode)}`);
      }}
    >
      Already have an account? Sign in
    </Link>
  );
}

function SignUpForm({
  joinCode,
  isSignedIn,
}: {
  readonly joinCode: string;
  /** Someone who was rejected asks again with the same email. */
  readonly isSignedIn: boolean;
}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const parts = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [lot, setLot] = useState<Lot | null>(null);
  const [residency, setResidency] = useState('');
  // What is left out of the first step, said when someone goes on.
  const [isMissing, setIsMissing] = useState(false);

  const goTo = (next: number) => {
    setStep(next);
    focusStep(parts, next);
  };
  const goToProblem = (problem: Error) => {
    const wrong = FIELDS.findIndex((fields) =>
      fields.some((field) => fieldError(problem, field) !== undefined),
    );
    if (wrong >= 0) {
      setStep(wrong);
    }
  };
  const google = useMutation({
    mutationFn: startGoogleSignUp,
    onSuccess: (url) => {
      window.location.assign(url);
    },
    onError: goToProblem,
  });
  const password = useMutation({
    mutationFn: signUp,
    onSuccess: async (_, input) => {
      await navigate('/verify-email', { state: { email: input.form.email.trim() } });
    },
    onError: goToProblem,
  });
  // Only one of the two holds an error: starting one clears the other.
  const error = password.error ?? google.error;
  const warning =
    generalError(error, FIELDS.flat()) ??
    (password.isIdle && google.isIdle ? googleSignUpMessage(searchParams.get('google')) : null);

  const homeOf = (data: FormData): Home => ({
    lotId: lot?.id,
    residency: residency || undefined,
    phone: textOf(data, 'phone'),
  });

  return (
    <form
      ref={form}
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isSearching()) {
          return;
        }
        if (step === 0) {
          const isReady = lot !== null && residency !== '';
          setIsMissing(!isReady);
          if (isReady) {
            goTo(1);
          }
          return;
        }
        if (step < LAST) {
          goTo(step + 1);
          return;
        }
        const data = new FormData(event.currentTarget);
        google.reset();
        password.mutate({
          joinCode,
          form: {
            ...homeOf(data),
            name: textOf(data, 'name'),
            email: textOf(data, 'email'),
            password: textOf(data, 'password'),
          },
        });
      }}
    >
      <Steps names={STEPS} at={step} />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <FormParts ref={parts}>
        <FormPart label={STEPS[0]} isShown={step === 0}>
          <p className={styles.intro}>
            Your HOA Admin approves every new member before you can see anything of your HOA.
          </p>
          {lot === null ? null : <LotPlate lot={lot} place={null} />}
          <LotPicker
            joinCode={joinCode}
            picked={lot}
            onPick={setLot}
            error={
              isMissing && lot === null
                ? 'Pick your lot from the list.'
                : fieldError(error, 'lotId')
            }
          />
          <RadioField
            legend="I am the"
            name="residency"
            look="tabs"
            choices={RESIDENCY_CHOICES}
            picked={residency}
            onPick={setResidency}
            error={
              isMissing && residency === ''
                ? 'Choose owner or tenant.'
                : fieldError(error, 'residency')
            }
          />
        </FormPart>
        <FormPart label={STEPS[1]} isShown={step === 1}>
          <TextField
            label="Full name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Ana Reyes"
            hint="With Google, we use the name of your Google account."
            error={fieldError(error, 'name')}
          />
          <TextField
            label="Mobile number (optional)"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="0917 000 0000"
            hint="So your HOA can reach you"
            error={fieldError(error, 'phone')}
          />
        </FormPart>
        <FormPart label={STEPS[2]} isShown={step === 2}>
          <GoogleButton
            busy={google.isPending || google.isSuccess}
            onPress={() => {
              if (form.current !== null) {
                password.reset();
                google.mutate({ joinCode, home: homeOf(new FormData(form.current)) });
              }
            }}
          >
            Continue with Google
          </GoogleButton>
          <div className={styles.divider}>or with your email</div>
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            placeholder="you@example.com"
            error={fieldError(error, 'email')}
          />
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 10 characters"
            hint="Common passwords like password123 are not allowed."
            error={fieldError(error, 'password')}
          />
        </FormPart>
      </FormParts>
      <ActionArea>
        {step === 0 ? (
          <>
            <Button>Next</Button>
            {isSignedIn ? null : <SignInInstead joinCode={joinCode} />}
          </>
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
            <Button busy={password.isPending}>{step < LAST ? 'Next' : 'Ask to join'}</Button>
          </StepButtons>
        )}
      </ActionArea>
    </form>
  );
}
