import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '../../components/button.tsx';
import { Drawer } from '../../components/drawer.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { changePassword, type OwnAccount, requestPasswordReset } from './auth-api.ts';
import styles from './auth.module.css';

/** Changes the password, or adds a first one to an account that only signs in with Google. */
export function PasswordDrawer({
  account: { email, signsInWith },
  onClose,
}: {
  readonly account: OwnAccount;
  readonly onClose: () => void;
}) {
  return (
    <Drawer
      label={signsInWith.password ? 'Change your password' : 'Add a password'}
      onClose={onClose}
    >
      {signsInWith.password ? <ChangeForm /> : <FirstPassword email={email} />}
    </Drawer>
  );
}

function ChangeForm() {
  const change = useMutation({ mutationFn: changePassword });
  if (change.isSuccess) {
    return (
      <Done title="Your password is changed">
        You are signed out on your other phones and computers. You stay signed in here.
      </Done>
    );
  }
  // The backend says this about the whole request, and it is about one field.
  const wrongPassword =
    change.error instanceof ApiError && change.error.code === 'wrong_current_password'
      ? change.error.message
      : undefined;
  const warning =
    wrongPassword !== undefined
      ? null
      : generalError(change.error, ['currentPassword', 'newPassword']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        change.mutate({
          currentPassword: textOf(form, 'currentPassword'),
          newPassword: textOf(form, 'newPassword'),
        });
      }}
    >
      <h2 className={styles.opened}>Change your password</h2>
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        placeholder="The one you use now"
        error={wrongPassword ?? fieldError(change.error, 'currentPassword')}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        placeholder="At least 10 characters"
        hint="Common passwords like password123 are not allowed."
        error={fieldError(change.error, 'newPassword')}
      />
      <p className={styles.helper}>Your other phones and computers will be signed out.</p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button busy={change.isPending}>Save new password</Button>
    </form>
  );
}

/** Through an emailed link, as after "Forgot password": there is no current password to ask for. */
function FirstPassword({ email }: { readonly email: string }) {
  const request = useMutation({ mutationFn: requestPasswordReset });
  if (request.isSuccess) {
    return (
      <Done title="Check your email">
        We sent a link to {email}. It works once and lasts 1 hour. Set your password there. After
        that you sign in again, here too.
      </Done>
    );
  }
  const warning = generalError(request.error, []);
  return (
    <>
      <h2 className={styles.opened}>Add a password</h2>
      <p className={styles.intro}>
        You sign in with Google now. With a password you can also get in without it. We’ll email you
        a link to set one.
      </p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button
        busy={request.isPending}
        onPress={() => {
          request.mutate(email);
        }}
      >
        Email me the link
      </Button>
    </>
  );
}

function Done({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <div aria-live="polite">
      <h2 className={styles.opened}>{title}</h2>
      <p className={styles.intro}>{children}</p>
    </div>
  );
}
