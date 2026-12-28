import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './auth.module.css';
import { googleSignUpMessage } from './google-message.ts';
import type { Lot } from './hoa-api.ts';
import { LOT_SEARCH, LotPicker } from './lot-picker.tsx';
import {
  fetchJoinPage,
  type Home,
  RESIDENCY_NAMES,
  signUp,
  startGoogleSignUp,
} from './member-api.ts';

const FIELDS = ['lotId', 'residency', 'phone', 'name', 'email', 'password'];
const RESIDENCY_CHOICES = [
  { value: 'owner', label: RESIDENCY_NAMES.owner },
  { value: 'tenant', label: RESIDENCY_NAMES.tenant },
];

/** Where an HOA's join link leads. */
export function JoinPage() {
  const { joinCode = '' } = useParams();
  const hoa = useQuery({
    queryKey: ['join', joinCode],
    queryFn: ({ signal }) => fetchJoinPage(joinCode, signal),
  });

  return (
    <Screen title={hoa.data === undefined ? 'Join your HOA' : `Join ${hoa.data.hoaName}`}>
      <Loaded query={hoa}>
        {({ hoaName, hasLots }) =>
          hasLots ? (
            <SignUpForm joinCode={joinCode} />
          ) : (
            <Warning>
              {hoaName} hasn’t set up lots yet, so you cannot sign up. Ask your HOA Admin, then open
              this link again.
            </Warning>
          )
        }
      </Loaded>
      <Link to="/sign-in" className={`${styles.link} ${styles.linkCentered}`}>
        Already have an account? Sign in
      </Link>
    </Screen>
  );
}

function SignUpForm({ joinCode }: { readonly joinCode: string }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const [lot, setLot] = useState<Lot | null>(null);

  const google = useMutation({
    mutationFn: startGoogleSignUp,
    onSuccess: (url) => {
      window.location.assign(url);
    },
  });
  const password = useMutation({
    mutationFn: signUp,
    onSuccess: async (_, input) => {
      await navigate('/verify-email', { state: { email: input.form.email.trim() } });
    },
  });
  // Only one of the two holds an error: starting one clears the other.
  const error = password.error ?? google.error;
  const warning =
    generalError(error, FIELDS) ??
    (password.isIdle && google.isIdle ? googleSignUpMessage(searchParams.get('google')) : null);

  const homeOf = (data: FormData): Home => ({
    lotId: lot?.id,
    residency: textOf(data, 'residency') || undefined,
    phone: textOf(data, 'phone'),
  });

  return (
    <form
      ref={form}
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const focused = document.activeElement;
        if (focused instanceof HTMLInputElement && focused.name === LOT_SEARCH) {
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
      <p className={styles.intro}>
        Your HOA Admin approves every new member before you can see anything of your HOA.
      </p>
      <LotPicker
        joinCode={joinCode}
        picked={lot}
        onPick={setLot}
        error={fieldError(error, 'lotId')}
      />
      <RadioField
        legend="I am the"
        name="residency"
        look="tabs"
        choices={RESIDENCY_CHOICES}
        error={fieldError(error, 'residency')}
      />
      <TextField
        label="Mobile number (optional)"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="0917 000 0000"
        error={fieldError(error, 'phone')}
      />
      <Button
        kind="secondary"
        busy={google.isPending || google.isSuccess}
        onPress={() => {
          if (form.current !== null) {
            password.reset();
            google.mutate({ joinCode, home: homeOf(new FormData(form.current)) });
          }
        }}
      >
        Continue with Google
      </Button>
      <div className={styles.divider}>or</div>
      <TextField
        label="Full name"
        name="name"
        type="text"
        autoComplete="name"
        placeholder="Ana Reyes"
        error={fieldError(error, 'name')}
      />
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
      {warning === null ? null : <Warning>{warning}</Warning>}
      <ActionArea>
        <Button busy={password.isPending}>Request to join</Button>
      </ActionArea>
    </form>
  );
}
