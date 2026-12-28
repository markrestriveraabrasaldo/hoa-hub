import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Note, Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { JoinLinkSheet } from './join-link-sheet.tsx';
import {
  decideRequest,
  fetchRequests,
  RESIDENCY_NAMES,
  type WaitingRequest,
} from './member-api.ts';

const REQUESTS_KEY = ['member-requests'];
const DONE = { approve: 'is approved', reject: 'is rejected' };

export function RequestsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const requests = useQuery({
    queryKey: [...REQUESTS_KEY, page],
    queryFn: ({ signal }) => fetchRequests(page, signal),
    placeholderData: keepPreviousData,
  });
  const decide = useMutation({
    mutationFn: decideRequest,
    onSettled: async () => {
      setRejecting(null);
      // After an error too: another admin may have been first.
      await queryClient.invalidateQueries({ queryKey: REQUESTS_KEY });
    },
  });
  const warning = generalError(decide.error, []);

  return (
    <DeskPage
      title="Join requests"
      summary="Check each person against your owner list before approving. They see nothing until you do."
    >
      {warning === null ? null : <Warning>{warning}</Warning>}
      {decide.isSuccess ? (
        <Decided
          name={decide.variables.request.name}
          decision={decide.variables.decision}
          emailSent={decide.data.emailSent}
        />
      ) : null}
      <Sheet title="Waiting for you">
        <Loaded query={requests}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>Nobody is waiting.</p> : null}
              <Rows label="Join requests">
                {items.map((request) => (
                  <Row
                    key={request.id}
                    title={request.name}
                    line={request.email}
                    end={
                      rejecting === request.id ? (
                        <AskFirst
                          question={`Reject ${request.name}? They can ask to join again.`}
                          yes="Reject"
                          busy={decide.isPending}
                          onYes={() => {
                            decide.mutate({ request, decision: 'reject' });
                          }}
                          onNo={() => {
                            setRejecting(null);
                          }}
                        />
                      ) : (
                        <>
                          <Button
                            label={`Approve ${request.name}`}
                            busy={decide.isPending}
                            onPress={() => {
                              decide.mutate({ request, decision: 'approve' });
                            }}
                          >
                            Approve
                          </Button>
                          <Button
                            kind="destructive"
                            label={`Reject ${request.name}`}
                            busy={decide.isPending}
                            onPress={() => {
                              setRejecting(request.id);
                            }}
                          >
                            Reject
                          </Button>
                        </>
                      )
                    }
                  >
                    <Details request={request} today={new Date(requests.dataUpdatedAt)} />
                  </Row>
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </Sheet>
      <Note>
        Requests expire after 30 days. If two admins act at once, the first decision counts.
      </Note>
      <JoinLinkSheet />
    </DeskPage>
  );
}

function Details({ request, today }: { readonly request: WaitingRequest; readonly today: Date }) {
  const { lotName, residency, requestedAt, lotMemberCount, reminded, removedBefore } = request;
  return (
    <>
      <p className={styles.question}>
        {lotName} · {RESIDENCY_NAMES[residency]} · {daysAgo(requestedAt, today)}
      </p>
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
