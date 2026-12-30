import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { CheckList } from '../../components/check-list.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { ActionArea, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import auth from './auth.module.css';
import { enterCode, startCodeSetup } from './code-api.ts';
import { CodeField, CodeSetupSteps } from './code-setup.tsx';
import styles from './code.module.css';
import { SignOutButton } from './sign-out-button.tsx';
import { meQuery } from './use-me.ts';
import { Welcome } from './welcome.tsx';

/** Takes the place of every page until an admin has typed their sign-in code, or set one up. */
export function SignInCodePage({ step }: { readonly step: 'set_up' | 'enter' }) {
  return step === 'enter' ? <EnterCode /> : <SetUpCode />;
}

function EnterCode() {
  const queryClient = useQueryClient();
  const [hasPhone, setHasPhone] = useState(true);
  const enter = useMutation({
    mutationFn: enterCode,
    // The page that was asked for opens in place of this one.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  });
  const warning = generalError(enter.error, ['code']);
  const error = fieldError(enter.error, 'code');
  return (
    <Screen title="Type your sign-in code" top={<Welcome />}>
      <form
        className={auth.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          enter.mutate({ code: textOf(form, 'code'), remember: form.has('remember') });
        }}
      >
        {warning === null ? null : <Warning>{warning}</Warning>}
        {hasPhone ? (
          <CodeField key="app" error={error} />
        ) : (
          <TextField
            key="backup"
            label="Backup code"
            name="code"
            type="text"
            autoComplete="off"
            look="code"
            maxLength={12}
            placeholder="7KQ2-M9XT"
            hint="One of the 8 codes that you saved. Each works once."
            error={error}
          />
        )}
        <CheckList
          legend="This phone or computer"
          name="remember"
          choices={[{ value: 'yes', label: 'Don’t ask again here for 30 days' }]}
        />
        {hasPhone ? null : (
          <Note>
            No backup codes either? Ask the Product Owner to turn your sign-in code off. You then
            set it up again.
          </Note>
        )}
        <ActionArea>
          <Button busy={enter.isPending}>Continue</Button>
          <button
            type="button"
            className={styles.other}
            onClick={() => {
              enter.reset();
              setHasPhone(!hasPhone);
            }}
          >
            {hasPhone ? 'I don’t have my phone' : 'Use my authenticator app'}
          </button>
        </ActionArea>
      </form>
      <SignOutButton />
    </Screen>
  );
}

function SetUpCode() {
  const queryClient = useQueryClient();
  const setup = useQuery({
    queryKey: ['sign-in-code', 'setup'],
    queryFn: () => startCodeSetup(),
    // A new key would not fit the account that was just added.
    staleTime: Infinity,
    gcTime: 0,
  });
  return (
    <Screen title="Set up your sign-in code">
      <p className={auth.intro}>
        Admins sign in with a code from their phone too. A stolen password is then not enough to get
        in.
      </p>
      <Loaded query={setup}>
        {(made) => (
          <CodeSetupSteps
            setup={made}
            onDone={() => {
              void queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
            }}
          />
        )}
      </Loaded>
      <SignOutButton />
    </Screen>
  );
}
