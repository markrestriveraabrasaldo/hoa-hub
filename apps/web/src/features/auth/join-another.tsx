import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Button, ButtonLink } from '../../components/button.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { ActionArea } from '../../components/screen.tsx';
import { isSearching } from '../../components/search-picker.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { keepForAfterSignIn } from '../../lib/after-sign-in.ts';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError } from '../../lib/form.ts';
import { addressIn } from '../../lib/page-hoa.ts';
import { ME_KEY } from '../../lib/query-client.ts';
import type { Me } from './auth-api.ts';
import styles from './auth.module.css';
import type { Lot } from './hoa-api.ts';
import { LotPicker } from './lot-picker.tsx';
import { LotPlate } from './lot-plan.tsx';
import { askToJoin, RESIDENCY_CHOICES } from './member-api.ts';
import { ownAccountQuery } from './use-me.ts';

interface JoinAnotherProps {
  readonly me: Me;
  readonly joinCode: string;
  readonly hoaId: number;
  readonly hoaName: string;
}

/** Whether someone who is signed in joins with the account they have. The others sign up, as a rejected person does again. */
export function joinsWithAccount(me: Me | null): me is Me {
  return (
    me !== null &&
    (me.codeStep !== null || me.isProductOwner || me.estate !== null || me.places.length > 0)
  );
}

/** What the join link of an HOA shows to someone who is signed in (`auth/second-hoa`). */
export function JoinAnother({ me, joinCode, hoaId, hoaName }: JoinAnotherProps) {
  if (me.codeStep !== null) {
    return (
      <>
        <Note>Finish signing in first. Then you come back here.</Note>
        <ButtonLink
          to="/"
          onPress={() => {
            keepForAfterSignIn(`/join/${encodeURIComponent(joinCode)}`);
          }}
        >
          Finish signing in
        </ButtonLink>
      </>
    );
  }
  const here = me.places.find((place) => place.hoaId === hoaId);
  if (here?.status === 'active') {
    return (
      <>
        <StateMessage title="You are in this HOA already">
          There is nothing to ask for. {hoaName} is one of your HOAs.
        </StateMessage>
        <ButtonLink to={addressIn(hoaId, '/')}>{`Open ${hoaName}`}</ButtonLink>
      </>
    );
  }
  if (here !== undefined) {
    return (
      <>
        <StateMessage kind="waiting" title="Waiting for approval">
          An HOA Admin of {hoaName} has to approve you first. We’ll email you as soon as you’re
          approved.
        </StateMessage>
        <BackToApp />
      </>
    );
  }
  const isOneOnly =
    me.isProductOwner || me.estate !== null || me.places.some(({ role }) => role === 'security');
  if (isOneOnly) {
    return (
      <NotHere>
        Guards, Estate Admins and Product Owners cannot join an HOA with their account. Use another
        email to join {hoaName}.
      </NotHere>
    );
  }
  if (me.places.every(({ status }) => status === 'waiting')) {
    return <NotHere>You can ask to join another HOA once your first one has approved you.</NotHere>;
  }
  return <AskForm joinCode={joinCode} hoaName={hoaName} />;
}

function NotHere({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <Warning>{children}</Warning>
      <BackToApp />
    </>
  );
}

function BackToApp() {
  return (
    <ButtonLink kind="secondary" to="/">
      Go to your HOA
    </ButtonLink>
  );
}

function AskForm({ joinCode, hoaName }: Pick<JoinAnotherProps, 'joinCode' | 'hoaName'>) {
  const queryClient = useQueryClient();
  const account = useQuery(ownAccountQuery);
  const [lot, setLot] = useState<Lot | null>(null);
  const [residency, setResidency] = useState('');
  const [isMissing, setIsMissing] = useState(false);
  const ask = useMutation({
    mutationFn: askToJoin,
    // Also after an error: the request may have arrived, and then the page says that it waits.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });
  const isCut = ask.error instanceof ApiError && ask.error.code === 'no_connection';
  const warning = isCut
    ? 'We got no answer, so your request may have arrived or not. You can send it again. It is never saved twice.'
    : generalError(ask.error, ['lotId', 'residency']);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isSearching()) {
          return;
        }
        const isReady = lot !== null && residency !== '';
        setIsMissing(!isReady);
        if (isReady) {
          ask.mutate({ joinCode, home: { lotId: lot.id, residency } });
        }
      }}
    >
      {warning === null ? null : <Warning>{warning}</Warning>}
      <p className={styles.intro}>
        You join with the account you have, so there is no new password. An HOA Admin of {hoaName}{' '}
        approves you before you can see anything there.
      </p>
      {lot === null ? null : <LotPlate lot={lot} place={null} />}
      <LotPicker
        joinCode={joinCode}
        picked={lot}
        onPick={setLot}
        error={
          isMissing && lot === null
            ? 'Pick your lot from the list.'
            : fieldError(ask.error, 'lotId')
        }
      />
      <RadioField
        legend="I am the"
        name="residency"
        look="tabs"
        choices={RESIDENCY_CHOICES}
        picked={residency}
        onPick={setResidency}
        error={
          isMissing && residency === ''
            ? 'Choose owner or tenant.'
            : fieldError(ask.error, 'residency')
        }
      />
      <Note>
        The admins of {hoaName} will see your name, email and mobile number
        {account.data === undefined
          ? ''
          : `: ${[account.data.name, account.data.email, account.data.phone ?? 'no mobile number'].join(', ')}`}
        . They are not told about your other HOA.
      </Note>
      <ActionArea>
        <Button busy={ask.isPending}>Ask to join</Button>
      </ActionArea>
    </form>
  );
}
