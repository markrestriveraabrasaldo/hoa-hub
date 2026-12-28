import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { requestPasswordReset } from './auth-api.ts';
import styles from './auth.module.css';

export function ForgotPasswordPage() {
  const request = useMutation({ mutationFn: requestPasswordReset });
  const warning = generalError(request.error, ['email']);

  return (
    <Screen title="Forgot password" backTo="/sign-in">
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
        {/* The same words whether or not the email has an account. */}
        {request.isSuccess ? (
          <Confirmation>
            If this email has an account, we sent a link. It works once and lasts 1 hour.
          </Confirmation>
        ) : null}
        <ActionArea>
          <Button busy={request.isPending}>Send reset link</Button>
        </ActionArea>
      </form>
    </Screen>
  );
}
