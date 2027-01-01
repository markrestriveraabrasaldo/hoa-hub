import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Letter } from '../../components/letter.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './auth.module.css';
import { acceptInvite, lookUpInvite } from './invite-api.ts';
import { tokenFromHash } from '../../lib/link-token.ts';

const INVITED_AS = {
  hoa_admin: 'Become an HOA Admin of',
  estate_admin: 'Become an Estate Admin of',
  security: 'Work as a guard at',
  product_owner: 'Become a Product Owner of',
};
const NOT_VALID =
  'This invite has expired or was already used. Ask whoever invited you for a new one.';

/** Where the link in an invite email leads. */
export function InvitePage() {
  const token = tokenFromHash(useLocation().hash);
  // A key, so a second invite opened in the same tab starts fresh.
  return token === null ? <NotValid /> : <Invitation key={token} token={token} />;
}

function NotValid() {
  return (
    <Screen title="Your invite">
      <Warning>{NOT_VALID}</Warning>
      <ButtonLink kind="secondary" to="/sign-in">
        Go to sign in
      </ButtonLink>
    </Screen>
  );
}

function Invitation({ token }: { readonly token: string }) {
  const invite = useQuery({
    queryKey: ['invite', token],
    queryFn: () => lookUpInvite(token),
    staleTime: Infinity,
    // Forgotten, with its secret, as soon as the person leaves the page.
    gcTime: 0,
  });
  const accept = useMutation({ mutationFn: acceptInvite });

  if (accept.isSuccess) {
    return (
      <Screen title="Your invite">
        <StateMessage title="Account created">You can sign in now.</StateMessage>
        <ButtonLink kind="secondary" to="/sign-in">
          Go to sign in
        </ButtonLink>
      </Screen>
    );
  }
  if (isNotValid(invite.error) || isNotValid(accept.error)) {
    return <NotValid />;
  }

  const warning = generalError(accept.error, ['name', 'password']);
  return (
    <Screen title={invite.data === undefined ? 'Your invite' : `Join ${invite.data.organisation}`}>
      <Loaded query={invite}>
        {({ organisation, role, email }) => (
          <form
            className={styles.form}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              accept.mutate({
                token,
                name: textOf(form, 'name'),
                password: textOf(form, 'password'),
              });
            }}
          >
            <Letter kicker="You are invited" title={`${INVITED_AS[role]} ${organisation}`}>
              For {email}, which your account will use. This invite works once.
            </Letter>
            {/* Lets a password manager save the password under the right email. */}
            <input type="hidden" name="email" autoComplete="username" value={email} />
            <TextField
              label="Full name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="As people here know you"
              error={fieldError(accept.error, 'name')}
            />
            <TextField
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 10 characters"
              hint="Common passwords like password123 are not allowed."
              error={fieldError(accept.error, 'password')}
            />
            {warning === null ? null : <Warning>{warning}</Warning>}
            <ActionArea>
              <Button busy={accept.isPending}>Create account</Button>
            </ActionArea>
          </form>
        )}
      </Loaded>
    </Screen>
  );
}

function isNotValid(error: Error | null): boolean {
  return error instanceof ApiError && error.code === 'invite_not_valid';
}
