import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Letter } from '../../components/letter.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { useNewsFromOtherTabs } from '../../lib/other-tabs.ts';
import { requestPasswordReset } from './auth-api.ts';
import styles from './auth.module.css';

export function ForgotPasswordPage() {
  const request = useMutation({ mutationFn: requestPasswordReset });
  const [isChanged, setIsChanged] = useState(false);
  // The emailed link opens in a tab of its own, and the password is set there.
  useNewsFromOtherTabs('password-changed', () => {
    // A tab that asked for nothing keeps its form.
    setIsChanged(request.isSuccess);
  });

  if (isChanged) {
    return (
      <Screen title="Forgot password">
        <StateMessage title="Password changed">
          You set a new password in another tab. You can close this one.
        </StateMessage>
        <ButtonLink to="/sign-in">Sign in</ButtonLink>
      </Screen>
    );
  }
  if (request.isSuccess) {
    return <CheckYourEmail email={request.variables} />;
  }
  const warning = generalError(request.error, ['email']);
  return (
    <Screen title="Forgot password" back={{ to: '/sign-in', name: 'sign in' }}>
      <p className={styles.intro}>
        Type the email you signed up with. We’ll send a link to set a new password.
      </p>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          request.mutate(textOf(new FormData(event.currentTarget), 'email'));
        }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          error={fieldError(request.error, 'email')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        <ActionArea>
          <Button busy={request.isPending}>Send reset link</Button>
        </ActionArea>
      </form>
    </Screen>
  );
}

/** Nothing is left to do here, so there is no form that looks like it still waits. */
function CheckYourEmail({ email }: { readonly email: string }) {
  const again = useMutation({ mutationFn: requestPasswordReset });
  const warning = generalError(again.error, []);

  return (
    <Screen title="Check your email" back={{ to: '/sign-in', name: 'sign in' }}>
      {/* The same words whether or not the email has an account. */}
      <Letter kicker="On its way" title="Open the link we sent">
        If {email} has an account, we sent it a link. It works once and lasts 1 hour. Set your new
        password there. You can close this page.
      </Letter>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {again.isSuccess ? (
        <Confirmation>
          If this email has an account, we sent a link. Nothing there? Wait a minute, then ask
          again.
        </Confirmation>
      ) : null}
      <Button
        kind="secondary"
        busy={again.isPending}
        onPress={() => {
          again.mutate(email);
        }}
      >
        Resend email
      </Button>
      <p className={`${styles.helper} ${styles.centered}`}>You can resend once a minute.</p>
    </Screen>
  );
}
