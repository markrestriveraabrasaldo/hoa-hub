import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/button.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { SmallPrint } from '../../components/small-print.tsx';
import { Warning } from '../../components/slip.tsx';
import { GoogleButton } from '../../components/google-button.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { signIn, startGoogleSignIn } from './auth-api.ts';
import styles from './auth.module.css';
import { googleMessage } from './google-message.ts';
import { meQuery } from './use-me.ts';
import { Welcome } from './welcome.tsx';

export function SignInPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const google = useMutation({
    mutationFn: startGoogleSignIn,
    onSuccess: (url) => {
      window.location.assign(url);
    },
  });
  const password = useMutation({
    mutationFn: signIn,
    onSuccess: async () => {
      // Whoever was signed in here before is forgotten.
      queryClient.removeQueries({ queryKey: meQuery.queryKey });
      await navigate('/', { replace: true });
    },
    onError: async (error, { email }) => {
      if (error instanceof ApiError && error.code === 'email_not_verified') {
        await navigate('/verify-email', { state: { email } });
      }
    },
  });

  // The newest result wins: what came back from Google shows until something else is tried.
  const warning =
    generalError(password.error, ['email', 'password']) ??
    generalError(google.error, []) ??
    (password.isIdle && google.isIdle ? googleMessage(searchParams.get('google')) : null);

  return (
    <Screen title="Sign in" top={<Welcome />}>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <GoogleButton
        busy={google.isPending || google.isSuccess}
        onPress={() => {
          password.reset();
          google.mutate();
        }}
      >
        Sign in with Google
      </GoogleButton>
      <div className={styles.divider}>or with your email</div>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          google.reset();
          password.mutate({ email: textOf(form, 'email'), password: textOf(form, 'password') });
        }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          error={fieldError(password.error, 'email')}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          error={fieldError(password.error, 'password')}
        />
        <p className={styles.helper}>
          After 5 wrong tries you’ll wait 15 minutes, and we’ll email you.
        </p>
        <ActionArea>
          <Button busy={password.isPending}>Sign in</Button>
          <Link to="/forgot-password" className={`${styles.link} ${styles.middle}`}>
            Forgot password?
          </Link>
          <p className={`${styles.helper} ${styles.centered}`}>
            New here? Ask your HOA for its join link.
          </p>
        </ActionArea>
      </form>
      <SmallPrint inNewTab />
    </Screen>
  );
}
