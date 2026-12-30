import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { z } from 'zod';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Letter } from '../../components/letter.tsx';
import { Screen } from '../../components/screen.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { tellOtherTabs, useNewsFromOtherTabs } from '../../lib/other-tabs.ts';
import { resendVerification, verifyEmail } from './auth-api.ts';
import styles from './auth.module.css';
import { tokenFromHash } from '../../lib/link-token.ts';

/** The sign-in page passes the email along when it sends someone here. */
const arrivedWith = z.object({ email: z.string() });

/**
 * Two ways in: the emailed link, which carries a token, and the sign-in page,
 * when the password was right but the email is not verified yet.
 */
export function VerifyEmailPage() {
  const location = useLocation();
  const token = tokenFromHash(location.hash);
  if (token !== null) {
    // A key, so a second link opened in the same tab starts fresh.
    return <OpenedLink key={token} token={token} />;
  }
  return <WaitForLink state={location.state} />;
}

function Verified({ children }: { readonly children: string }) {
  return (
    <Screen title="Verify your email">
      <StateMessage title="Email verified">{children}</StateMessage>
      <ButtonLink to="/sign-in">Sign in</ButtonLink>
    </Screen>
  );
}

function WaitForLink({ state: given }: { readonly state: unknown }) {
  const [isVerified, setIsVerified] = useState(false);
  // The emailed link opens in a tab of its own.
  useNewsFromOtherTabs('email-verified', () => {
    setIsVerified(true);
  });
  if (isVerified) {
    return <Verified>You opened the link in another tab. You can close this one.</Verified>;
  }
  const state = arrivedWith.safeParse(given);
  return state.success ? <CheckYourEmail email={state.data.email} /> : <AskForLink />;
}

function OpenedLink({ token }: { readonly token: string }) {
  // Opening the link is what verifies the email, so there is no button to
  // press. As a query it is sent once, however often React draws the page.
  const verification = useQuery({
    queryKey: ['auth', 'verify-email', token],
    queryFn: async () => {
      await verifyEmail(token);
      tellOtherTabs('email-verified');
      return true;
    },
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  if (verification.isPending) {
    return (
      <Screen title="Verify your email">
        <output>Verifying your email…</output>
      </Screen>
    );
  }
  if (verification.isSuccess) {
    return <Verified>You can sign in now.</Verified>;
  }
  const { error } = verification;
  if (error instanceof ApiError && error.code === 'link_not_valid') {
    return <AskForLink warning={error.message} />;
  }
  return (
    <Screen title="Verify your email">
      <Warning>{generalError(error, [])}</Warning>
      <Button
        kind="secondary"
        busy={verification.isFetching}
        onPress={() => void verification.refetch()}
      >
        Try again
      </Button>
    </Screen>
  );
}

function CheckYourEmail({ email }: { readonly email: string }) {
  const resend = useMutation({ mutationFn: resendVerification });

  return (
    <Screen title="Check your email" back={{ to: '/sign-in', name: 'sign in' }}>
      <Letter kicker="Almost there" title="Verify your email">
        Your email must be verified before you can sign in. Open the link we sent to {email}. The
        link lasts 24 hours.
      </Letter>
      <ResendResult error={resend.error} sent={resend.isSuccess} />
      <Button
        kind="secondary"
        busy={resend.isPending}
        onPress={() => {
          resend.mutate(email);
        }}
      >
        Resend email
      </Button>
      <p className={`${styles.helper} ${styles.centered}`}>You can resend once a minute.</p>
    </Screen>
  );
}

function AskForLink({ warning }: { readonly warning?: string }) {
  const resend = useMutation({ mutationFn: resendVerification });

  return (
    <Screen title="Verify your email" back={{ to: '/sign-in', name: 'sign in' }}>
      {warning === undefined || !resend.isIdle ? null : <Warning>{warning}</Warning>}
      <p className={styles.intro}>
        Type the email you signed up with. We’ll send a new link to verify it.
      </p>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          resend.mutate(textOf(new FormData(event.currentTarget), 'email'));
        }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          error={fieldError(resend.error, 'email')}
        />
        <ResendResult error={resend.error} sent={resend.isSuccess} />
        <Button busy={resend.isPending}>Send a new link</Button>
      </form>
    </Screen>
  );
}

function ResendResult({ error, sent }: { readonly error: Error | null; readonly sent: boolean }) {
  const warning = generalError(error, ['email']);
  if (warning !== null) {
    return <Warning>{warning}</Warning>;
  }
  // The same words for every email, so they do not tell who has an account.
  return sent ? (
    <Confirmation>
      If this email still needs verifying, we sent it a link. Nothing there? Wait a minute, then ask
      again.
    </Confirmation>
  ) : null;
}
