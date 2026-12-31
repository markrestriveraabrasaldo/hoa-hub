import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { StepButtons } from '../../components/form-part.tsx';
import { QrCode } from '../../components/qr-code.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Confirmation, Note, Warning } from '../../components/slip.tsx';
import { Steps } from '../../components/steps.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import auth from './auth.module.css';
import { type CodeSetup, finishCodeSetup } from './code-api.ts';
import styles from './code.module.css';

const STEPS = ['Add the account', 'Type the code', 'Backup codes'];
const WAYS = [
  { value: 'qr', label: 'Scan the QR code' },
  { value: 'key', label: 'Use the key' },
];

/** The name that an authenticator app shows after a scan. The link of the QR code holds it. */
function nameIn(link: string): string {
  return new URLSearchParams(link.split('?')[1]).get('issuer') ?? 'HOA Hub';
}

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
  // A phone cannot scan its own screen, so the key comes first there.
  const [way, setWay] = useState(() =>
    window.matchMedia('(min-width: 760px)').matches ? 'qr' : 'key',
  );
  const name = nameIn(link);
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
        <div>
          <RadioField
            legend="How to add it"
            name="way"
            look="tabs"
            choices={WAYS}
            picked={way}
            onPick={setWay}
          />
          {way === 'qr' ? (
            <section aria-label="Scan the QR code" className={styles.way}>
              <p className={auth.helper}>
                For when this page is open on a computer, or on another phone than the authenticator
                app.
              </p>
              <ol className={styles.guide}>
                <li>On your phone, open the authenticator app.</li>
                <li>
                  <span>
                    Press the plus sign <b>(+)</b>, then <b>Scan a QR code</b>.
                  </span>
                </li>
                <li>
                  Point the phone’s camera at this square.
                  <QrCode link={link} label="QR code for your authenticator app" />
                </li>
                <li>
                  <span>
                    The app now shows <b>{name}</b> with 6 numbers under it.
                  </span>
                </li>
              </ol>
              <Note>
                Is the authenticator app on this same phone? A phone cannot scan its own screen.
                <button
                  type="button"
                  className={styles.switch}
                  onClick={() => {
                    setWay('key');
                  }}
                >
                  Use the key
                </button>
              </Note>
            </section>
          ) : (
            <section aria-label="Use the key" className={styles.way}>
              <p className={auth.helper}>For when the authenticator app is on this same phone.</p>
              <ol className={styles.guide}>
                <li>
                  Copy this key.
                  <span className={styles.letters}>{key.replaceAll(/(.{4})(?=.)/g, '$1 ')}</span>
                  <CopyButton text={key} word="Copy key" done="The key is copied." />
                </li>
                <li>
                  <span>
                    Open the authenticator app and press the plus sign <b>(+)</b>.
                  </span>
                </li>
                <li>
                  <span>
                    Choose <b>Enter a setup key</b>. Some apps call it <b>Enter code manually</b>.
                  </span>
                </li>
                <li>
                  <span>
                    For the name, type one that you will know again, such as <b>HOA Hub</b>. Then
                    paste the key. It pastes as one long line, and that is right.
                  </span>
                </li>
                <li>
                  <span>
                    Leave <b>Time based</b> as it is and press <b>Add</b>. The app now shows that
                    name with 6 numbers under it.
                  </span>
                </li>
              </ol>
            </section>
          )}
        </div>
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
      <section aria-label="Example" className={styles.example}>
        <p className={styles.label}>In your authenticator app, look for this</p>
        <div className={styles.entry}>
          <p>
            <b>{name}</b>
            <span>or the name that you typed</span>
            <span className={styles.numbers}>482 913</span>
          </p>
          <span aria-hidden="true" className={styles.clock} />
        </div>
        <p className={auth.helper}>
          This is an example. Your numbers are different, and they change every 30 seconds.
        </p>
      </section>
      <CodeField
        error={fieldError(finish.error, 'code')}
        hint="The 6 numbers that the app shows for this account. If they change while you type, use the new ones."
      />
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
export function CodeField({
  error,
  hint = 'The 6 numbers that it shows now.',
}: {
  readonly error: string | undefined;
  readonly hint?: string;
}) {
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
      hint={hint}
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
