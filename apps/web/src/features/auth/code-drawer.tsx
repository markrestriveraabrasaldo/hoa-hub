import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Drawer } from '../../components/drawer.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import auth from './auth.module.css';
import { codeStatusQuery, renewBackupCodes, startCodeSetup, turnOffCode } from './code-api.ts';
import { BackupCodes, CodeSetupSteps } from './code-setup.tsx';

/** `8 backup codes left`. */
export function codesLeftText(count: number): string {
  return count === 0
    ? 'No backup codes left. Make new ones.'
    : `${String(count)} backup ${count === 1 ? 'code' : 'codes'} left`;
}

/** Moves the sign-in code to a new phone, or makes new backup codes. Both need a code first. */
export function CodeDrawer({ onClose }: { readonly onClose: () => void }) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const status = useQuery(codeStatusQuery);
  const [doing, setDoing] = useState<'phone' | 'codes' | null>(null);
  const move = useMutation({ mutationFn: startCodeSetup });
  const renew = useMutation({ mutationFn: renewBackupCodes });
  const { error, isPending } = doing === 'codes' ? renew : move;
  const warning = generalError(error, ['code']);

  const finish = async (said: string) => {
    await queryClient.invalidateQueries({ queryKey: codeStatusQuery.queryKey });
    sayDone(said);
    onClose();
  };
  return (
    <Drawer label="Sign-in code" onClose={onClose}>
      <h2 className={auth.opened}>
        {doing === 'phone'
          ? 'Use a new phone'
          : doing === 'codes'
            ? 'New backup codes'
            : 'Sign-in code'}
      </h2>
      {move.isSuccess ? (
        <CodeSetupSteps
          setup={move.data}
          onDone={() => void finish('Your sign-in code is on the new phone.')}
        />
      ) : renew.isSuccess ? (
        <BackupCodes
          codes={renew.data}
          onDone={() => void finish('Your old backup codes no longer work.')}
        />
      ) : doing === null ? (
        <>
          <p className={auth.intro}>
            We ask for a code from your authenticator app when you sign in.
          </p>
          {status.data === undefined ? null : (
            <p className={auth.helper}>{codesLeftText(status.data.backupCodesLeft)}</p>
          )}
          <Button
            kind="secondary"
            onPress={() => {
              setDoing('phone');
            }}
          >
            Use a new phone
          </Button>
          <Button
            kind="secondary"
            onPress={() => {
              setDoing('codes');
            }}
          >
            New backup codes
          </Button>
        </>
      ) : (
        <form
          className={auth.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const code = textOf(new FormData(event.currentTarget), 'code');
            (doing === 'phone' ? move : renew).mutate(code);
          }}
        >
          <p className={auth.intro}>
            {doing === 'phone'
              ? 'The phone you use now works until the new one is ready.'
              : 'The backup codes that you have now stop working.'}
          </p>
          <TextField
            label="Code"
            name="code"
            type="text"
            autoComplete="one-time-code"
            look="code"
            maxLength={12}
            placeholder="123456"
            hint="From the authenticator app you use now, or one of your backup codes."
            error={fieldError(error, 'code')}
          />
          {warning === null ? null : <Warning>{warning}</Warning>}
          <Button busy={isPending}>Continue</Button>
        </form>
      )}
    </Drawer>
  );
}

/** A Product Owner helps an admin who lost their phone and their backup codes. */
export function TurnOffDrawer({ onClose }: { readonly onClose: () => void }) {
  const sayDone = useSayDone();
  const turnOff = useMutation({
    mutationFn: turnOffCode,
    onSuccess: () => {
      sayDone('Their code is off. They set up a new one when they sign in.');
      onClose();
    },
  });
  const warning = generalError(turnOff.error, ['email']);
  return (
    <Drawer label="Help an admin" onClose={onClose}>
      <h2 className={auth.opened}>An admin lost their phone</h2>
      <form
        className={auth.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          turnOff.mutate(textOf(new FormData(event.currentTarget), 'email'));
        }}
      >
        <p className={auth.intro}>
          Call them first, on a number you know, to be sure that it is them. Turning their code off
          signs them out everywhere. They set up a new code when they sign in again.
        </p>
        <TextField
          label="Their email"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="admin@example.com"
          hint="It is recorded in the audit trail, and they get an email."
          error={fieldError(turnOff.error, 'email')}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button kind="destructive" busy={turnOff.isPending}>
          Turn off their code
        </Button>
      </form>
    </Drawer>
  );
}
