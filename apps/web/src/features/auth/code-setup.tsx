import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { StepButtons } from '../../components/form-part.tsx';
import { QrCode } from '../../components/qr-code.tsx';
import { Confirmation, Note, Warning } from '../../components/slip.tsx';
import { Steps } from '../../components/steps.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import auth from './auth.module.css';
import { type CodeSetup, finishCodeSetup } from './code-api.ts';
import styles from './code.module.css';

const STEPS = ['Add the account', 'Type the code', 'Backup codes'];

/** Adds the account to an authenticator app, proves it with a code, and gives the backup codes. */
export function CodeSetupSteps({
  setup: { key, link },
  onDone,
}: {
  readonly setup: CodeSetup;
  /** The person has saved their backup codes. */
  readonly onDone: () => void;
}) {
  const [isAdded, setIsAdded] = useState(false);
  const finish = useMutation({ mutationFn: finishCodeSetup });
  const warning = generalError(finish.error, ['code']);

  if (finish.isSuccess) {
    return (
      <div className={auth.form}>
        <Steps names={STEPS} at={2} />
        <BackupCodes codes={finish.data} onDone={onDone} />
      </div>
    );
  }
  if (!isAdded) {
    return (
      <div className={auth.form}>
        <Steps names={STEPS} at={0} />
        <p className={auth.intro}>
          Use a free app such as Google Authenticator or Microsoft Authenticator. It shows a new
          code every 30 seconds.
        </p>
        <div className={styles.scan}>
          <QrCode link={link} label="QR code for your authenticator app" />
          <div>
            <b>Scan this with your authenticator app</b>
            <p className={auth.helper}>In that app, press the plus sign, then scan.</p>
          </div>
        </div>
        <section aria-label="Key" className={styles.key}>
          <p className={auth.helper}>
            On the same phone? Copy this key. In the authenticator app, choose to type a key and
            paste it.
          </p>
          <p className={styles.letters}>{key.replaceAll(/(.{4})(?=.)/g, '$1 ')}</p>
          <CopyButton text={key} word="Copy key" done="The key is copied." />
        </section>
        <Button
          onPress={() => {
            setIsAdded(true);
          }}
        >
          I added it
        </Button>
      </div>
    );
  }
  return (
    <form
      className={auth.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        finish.mutate(textOf(new FormData(event.currentTarget), 'code'));
      }}
    >
      <Steps names={STEPS} at={1} />
      <CodeField error={fieldError(finish.error, 'code')} />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <StepButtons>
        <Button
          kind="secondary"
          onPress={() => {
            finish.reset();
            setIsAdded(false);
          }}
        >
          Back
        </Button>
        <Button busy={finish.isPending}>Check the code</Button>
      </StepButtons>
    </form>
  );
}

/** The 6 numbers of an authenticator app. */
export function CodeField({ error }: { readonly error: string | undefined }) {
  return (
    <TextField
      label="Code from your authenticator app"
      name="code"
      type="count"
      autoComplete="one-time-code"
      look="code"
      // Some apps show a space in the middle, which comes along when it is pasted.
      maxLength={7}
      placeholder="123456"
      hint="The 6 numbers that it shows now."
      error={error}
    />
  );
}

/** Shown once, right after they were made. */
export function BackupCodes({
  codes,
  onDone,
}: {
  readonly codes: readonly string[];
  readonly onDone: () => void;
}) {
  return (
    <>
      <p className={auth.intro}>
        If you lose your phone, one of these lets you in. Each works once.
      </p>
      <ul aria-label="Backup codes" className={styles.codes}>
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <CopyButton text={codes.join('\n')} word="Copy all" done="The codes are copied." />
      <Note>We show them only once. Keep them somewhere other than this phone.</Note>
      <Button onPress={onDone}>I saved them</Button>
    </>
  );
}

function CopyButton({
  text,
  word,
  done,
}: {
  readonly text: string;
  readonly word: string;
  readonly done: string;
}) {
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(text) });
  return (
    <>
      <Button
        kind="secondary"
        onPress={() => {
          copy.mutate();
        }}
      >
        {word}
      </Button>
      {copy.isSuccess ? <Confirmation>{done}</Confirmation> : null}
      {copy.isError ? <Warning>It could not be copied. Select it above instead.</Warning> : null}
    </>
  );
}
