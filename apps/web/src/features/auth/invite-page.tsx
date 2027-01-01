import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Letter } from '../../components/letter.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './auth.module.css';
import { acceptInvite, acceptSignedIn, type InviteDetails, lookUpInvite } from './invite-api.ts';
import { keepSecretForAfterSignIn } from '../../lib/after-sign-in.ts';
import { tellOtherTabs } from '../../lib/other-tabs.ts';
import { setPageHoa } from '../../lib/page-hoa.ts';
import { meQuery } from './use-me.ts';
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
        {(details) =>
          details.accept !== 'new_password' ? (
            <WithAccount token={token} invite={details} />
          ) : (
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
              <InviteLetter invite={details} />
              {/* Lets a password manager save the password under the right email. */}
              <input type="hidden" name="email" autoComplete="username" value={details.email} />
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
          )
        }
      </Loaded>
    </Screen>
  );
}

function InviteLetter({ invite }: { readonly invite: InviteDetails }) {
  const { organisation, role, email, accept } = invite;
  return (
    <Letter kicker="You are invited" title={`${INVITED_AS[role]} ${organisation}`}>
      For {email}
      {accept === 'new_password'
        ? ', which your account will use. This invite works once.'
        : '. This invite works once.'}
    </Letter>
  );
}

/** For an email that has an account already (`auth/second-hoa`). */
function WithAccount({
  token,
  invite,
}: {
  readonly token: string;
  readonly invite: InviteDetails;
}) {
  const queryClient = useQueryClient();
  const goTo = useNavigate();
  const me = useQuery(meQuery);
  const accept = useMutation({
    mutationFn: () => acceptSignedIn(token),
    onSuccess: async () => {
      // The new HOA is open now, and the one before must not show in it.
      queryClient.clear();
      setPageHoa(null);
      tellOtherTabs('hoa-changed');
      await goTo('/', { replace: true });
    },
  });

  if (invite.accept === 'needs_own_email') {
    return (
      <>
        <InviteLetter invite={invite} />
        <Warning>
          A guard needs an email of their own, and this one has an account in an HOA already. Ask
          whoever invited you to send the invite to another email. Your account stays as it is.
        </Warning>
      </>
    );
  }
  if (invite.accept === 'not_possible') {
    return (
      <>
        <InviteLetter invite={invite} />
        <Warning>
          The account with this email cannot accept this invite. Ask whoever invited you to send it
          to another email. Your account stays as it is.
        </Warning>
      </>
    );
  }
  if (me.isPending) {
    return <Waiting />;
  }
  if (me.data === undefined || me.error !== null || me.data.codeStep !== null) {
    return (
      <>
        <InviteLetter invite={invite} />
        <Note>
          You have an account with this email, so you need no new password. Sign in with it, and
          then accept. If you don’t come back here by yourself, open the link in the email again.
        </Note>
        <ButtonLink
          to={me.data === undefined || me.error !== null ? '/sign-in' : '/'}
          onPress={() => {
            keepSecretForAfterSignIn(`/invite#token=${token}`);
          }}
        >
          Sign in to accept
        </ButtonLink>
      </>
    );
  }
  if (isNotValid(accept.error)) {
    return <Warning>{NOT_VALID}</Warning>;
  }
  const warning = generalError(accept.error, []);
  return (
    <>
      <InviteLetter invite={invite} />
      <p className={styles.intro}>
        You are signed in, so this is added to the account you have. Admins need a sign-in code, and
        we ask for it next if you have none.
      </p>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <ActionArea>
        <Button
          busy={accept.isPending}
          onPress={() => {
            accept.mutate();
          }}
        >
          Accept the invite
        </Button>
      </ActionArea>
    </>
  );
}

function isNotValid(error: Error | null): boolean {
  return error instanceof ApiError && error.code === 'invite_not_valid';
}
