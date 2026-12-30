import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { IdCard } from '../../components/id-card.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, RowButton, Stamp } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { generalError } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import letterStyles from './invite-list.module.css';
import { JoinLinkSheet } from './join-link-sheet.tsx';
import {
  decideRequest,
  fetchRequests,
  RESIDENCY_NAMES,
  type WaitingRequest,
} from './member-api.ts';

const REQUESTS_KEY = ['member-requests'];
const DONE = { approve: 'is approved', reject: 'is rejected' };

/** The people who ask to join. Pressing one shows who it is, to let them in or not. */
export function RequestsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const opened = useOpened<number | 'link'>();
  const requests = useQuery({
    queryKey: [...REQUESTS_KEY, page],
    queryFn: ({ signal }) => fetchRequests(page, signal),
    placeholderData: keepPreviousData,
  });
  const decide = useMutation({
    mutationFn: decideRequest,
    onSettled: async () => {
      opened.close();
      // After an error too: another admin may have been first.
      await queryClient.invalidateQueries({ queryKey: REQUESTS_KEY });
    },
  });
  const warning = generalError(decide.error, []);
  const items = requests.data?.items ?? [];
  const request = items.find(({ id }) => id === opened.item);
  const today = new Date(requests.dataUpdatedAt);

  return (
    <DeskPage
      title="Join requests"
      summary="People who want to join. They see nothing until you approve them."
      action={
        <Button
          kind="secondary"
          onPress={(button) => {
            opened.show('link', button);
          }}
        >
          Join link
        </Button>
      }
    >
      {warning === null ? null : <Warning>{warning}</Warning>}
      {decide.isSuccess ? (
        <Decided
          name={decide.variables.request.name}
          decision={decide.variables.decision}
          emailSent={decide.data.emailSent}
        />
      ) : null}
      <WithDrawer
        beside={
          opened.item === 'link' ? (
            <Drawer label="Join link" onClose={opened.close}>
              <JoinLinkSheet />
            </Drawer>
          ) : request !== undefined ? (
            <Drawer label={request.name} onClose={opened.close}>
              <Decide
                key={request.id}
                request={request}
                today={today}
                busy={decide.isPending}
                onDecide={(decision) => {
                  decide.mutate({ request, decision });
                }}
              />
            </Drawer>
          ) : items.length === 0 ? null : (
            <DrawerHint>Press a request to see who it is, then approve or reject it.</DrawerHint>
          )
        }
      >
        <Loaded query={requests} shape="stubs">
          {({ items: shown, total }) => (
            <>
              {total === 0 ? (
                <p className={styles.intro}>
                  Nobody is waiting. Share your join link, and new residents show up here.
                </p>
              ) : null}
              <ul aria-label="Join requests" className={letterStyles.letters}>
                {shown.map((one) => (
                  <li
                    key={one.id}
                    className={
                      one.id === request?.id
                        ? `${letterStyles.letter} ${letterStyles.picked}`
                        : letterStyles.letter
                    }
                  >
                    <div className={letterStyles.text}>
                      <p className={letterStyles.email}>{one.name}</p>
                      <p className={letterStyles.line}>
                        {one.lotName} · {RESIDENCY_NAMES[one.residency]}
                      </p>
                    </div>
                    <Stamp kind={one.reminded ? 'review' : 'waiting'}>
                      {daysAgo(one.requestedAt, today)}
                    </Stamp>
                    <RowButton
                      label={`Open the request of ${one.name}`}
                      isOpen={one.id === request?.id}
                      onPress={(button) => {
                        opened.show(one.id, button);
                      }}
                    />
                  </li>
                ))}
              </ul>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
        <p className={styles.helper}>
          Requests expire after 30 days. If two admins act at once, the first decision counts.
        </p>
      </WithDrawer>
    </DeskPage>
  );
}

/** Who asks, as an ID card, and the decision. */
function Decide({
  request,
  today,
  busy,
  onDecide,
}: {
  readonly request: WaitingRequest;
  readonly today: Date;
  readonly busy: boolean;
  readonly onDecide: (decision: keyof typeof DONE) => void;
}) {
  const [isRejecting, setIsRejecting] = useState(false);
  const { name, email, lotName, residency } = request;
  return (
    <>
      <IdCard name={name} line={`${lotName} · ${RESIDENCY_NAMES[residency]}`} contact={[email]} />
      <Details request={request} today={today} />
      {isRejecting ? (
        <AskFirst
          question={`Reject ${name}? They can ask to join again.`}
          yes="Reject"
          busy={busy}
          onYes={() => {
            onDecide('reject');
          }}
          onNo={() => {
            setIsRejecting(false);
          }}
        />
      ) : (
        <>
          <p className={styles.intro}>
            Check them against your owner list. They see nothing until you approve.
          </p>
          <div className={styles.choices}>
            <Button
              busy={busy}
              onPress={() => {
                onDecide('approve');
              }}
            >
              Approve
            </Button>
            <Button
              kind="destructive"
              busy={busy}
              onPress={() => {
                setIsRejecting(true);
              }}
            >
              Reject
            </Button>
          </div>
        </>
      )}
    </>
  );
}

function Details({ request, today }: { readonly request: WaitingRequest; readonly today: Date }) {
  const { requestedAt, lotMemberCount, reminded, removedBefore } = request;
  return (
    <>
      <p className={styles.question}>Asked {daysAgo(requestedAt, today)}</p>
      {lotMemberCount === 0 && !reminded && !removedBefore ? null : (
        <div className={styles.stamps}>
          {removedBefore ? <Stamp kind="problem">Removed before</Stamp> : null}
          {lotMemberCount === 0 ? null : (
            <Stamp kind="review">
              {`Lot already has ${String(lotMemberCount)} ${lotMemberCount === 1 ? 'member' : 'members'}`}
            </Stamp>
          )}
          {reminded ? <Stamp kind="review">Reminder sent</Stamp> : null}
        </div>
      )}
    </>
  );
}

function Decided({
  name,
  decision,
  emailSent,
}: {
  readonly name: string;
  readonly decision: keyof typeof DONE;
  readonly emailSent: boolean;
}) {
  return emailSent ? (
    <Confirmation>
      {name} {DONE[decision]}. We emailed them.
    </Confirmation>
  ) : (
    <Warning>
      {name} {DONE[decision]}, but we could not email them. Please tell them yourself.
    </Warning>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;
const RELATIVE = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** `today`, `yesterday`, `3 days ago`, by the calendar and not by the hour. */
function daysAgo(then: Date, now: Date): string {
  return RELATIVE.format(Math.min(0, dayNumber(then) - dayNumber(now)), 'day');
}

function dayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}
