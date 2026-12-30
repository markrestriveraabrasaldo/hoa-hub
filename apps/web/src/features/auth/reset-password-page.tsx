import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { tellOtherTabs } from '../../lib/other-tabs.ts';
import { checkResetLink, resetPassword } from './auth-api.ts';
import styles from './auth.module.css';
import { tokenFromHash } from '../../lib/link-token.ts';

/** Kept in the tab's history, so a refresh still says it. The token is gone from the address by then. */
const finished = z.object({ isChanged: z.literal(true) });

export function ResetPasswordPage() {
  const { hash, state } = useLocation();
  const token = tokenFromHash(hash);

  if (finished.safeParse(state).success) {
    return (
      <Screen title="Set a new password">
        <StateMessage title="Password changed">
          Sign in with your new password. Your other devices are signed out.
        </StateMessage>
        <ButtonLink to="/sign-in">Sign in</ButtonLink>
      </Screen>
    );
  }
  return token === null ? <LinkNotValid /> : <OpenedLink key={token} token={token} />;
}

function LinkNotValid() {
  return (
    <Screen title="Set a new password" back={{ to: '/sign-in', name: 'sign in' }}>
      <Warning>This link has expired or was already used. Ask for a new one.</Warning>
      <ButtonLink kind="secondary" to="/forgot-password">
        Send a new link
      </ButtonLink>
    </Screen>
  );
}

function OpenedLink({ token }: { readonly token: string }) {
  // Asked first, so nobody types a password for a link that no longer works.
  const link = useQuery({
    queryKey: ['auth', 'reset-link', token],
    queryFn: async () => {
      await checkResetLink(token);
      return true;
    },
    // Typing goes on undisturbed: saving checks the link again.
    staleTime: Infinity,
    gcTime: 0,
  });
  if (isLinkNotValid(link.error)) {
    return <LinkNotValid />;
  }
  if (!link.isSuccess) {
    return (
      <Screen title="Set a new password" back={{ to: '/sign-in', name: 'sign in' }}>
        <Loaded query={link}>{() => null}</Loaded>
      </Screen>
    );
  }
  return <NewPasswordForm token={token} />;
}

function isLinkNotValid(error: Error | null): boolean {
  return error instanceof ApiError && error.code === 'link_not_valid';
}

function NewPasswordForm({ token }: { readonly token: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [differs, setDiffers] = useState(false);
  const reset = useMutation({
    mutationFn: resetPassword,
    onSuccess: async () => {
      tellOtherTabs('password-changed');
      await navigate('/reset-password', { replace: true, state: { isChanged: true } });
      // The reset ended every session, this browser's too.
      queryClient.clear();
    },
  });

  if (isLinkNotValid(reset.error)) {
    return <LinkNotValid />;
  }
  const warning = generalError(reset.error, ['password']);
  return (
    <Screen title="Set a new password" back={{ to: '/sign-in', name: 'sign in' }}>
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
