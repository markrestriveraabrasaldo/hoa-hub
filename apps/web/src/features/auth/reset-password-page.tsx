import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Button } from '../../components/button.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { resetPassword } from './auth-api.ts';
import styles from './auth.module.css';
import { tokenFromHash } from '../../lib/link-token.ts';

export function ResetPasswordPage() {
  const token = tokenFromHash(useLocation().hash);
  const queryClient = useQueryClient();
  const [differs, setDiffers] = useState(false);
  const reset = useMutation({
    mutationFn: resetPassword,
    // The reset ended every session, this browser's too.
    onSuccess: () => {
      queryClient.clear();
    },
  });

  if (reset.isSuccess) {
    return (
      <Screen title="Set a new password">
        <StateMessage title="Password changed">
          Sign in with your new password. Your other devices are signed out.
        </StateMessage>
        <Link to="/sign-in" className={`${styles.link} ${styles.linkCentered}`}>
          Go to sign in
        </Link>
      </Screen>
    );
  }

  const linkFailed = reset.error instanceof ApiError && reset.error.code === 'link_not_valid';
  if (token === null || linkFailed) {
    return (
      <Screen title="Set a new password" backTo="/sign-in">
        <Warning>This link has expired or was already used. Ask for a new one.</Warning>
        <Link to="/forgot-password" className={`${styles.link} ${styles.linkCentered}`}>
          Send a new link
        </Link>
      </Screen>
    );
  }

  const warning = generalError(reset.error, ['password']);
  return (
    <Screen title="Set a new password" backTo="/sign-in">
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const password = textOf(form, 'password');
          const same = password === textOf(form, 'again');
          setDiffers(!same);
          if (same) {
            reset.mutate({ token, password });
          }
        }}
      >
        <TextField
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 10 characters"
          hint="Common passwords like password123 are not allowed."
          error={fieldError(reset.error, 'password')}
        />
        <TextField
          label="Type it again"
          name="again"
          type="password"
          autoComplete="new-password"
          error={differs ? 'The two passwords are not the same.' : undefined}
        />
        <Note>Changing your password signs you out on your other devices.</Note>
        {warning === null ? null : <Warning>{warning}</Warning>}
        <ActionArea>
          <Button busy={reset.isPending}>Save password</Button>
        </ActionArea>
      </form>
    </Screen>
  );
}
