import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigationType, useParams } from 'react-router';
import { DeskPage } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { ActionArea, Columns, Screen } from '../../components/screen.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { visitorLink } from '../../lib/link-token.ts';
import { typeName, visitedStatusOf } from './pass-words.ts';
import { fetchPass, type PassDetails } from './passes-api.ts';
import styles from './passes.module.css';
import { ShareLink } from './share-link.tsx';
import { Ticket } from './ticket.tsx';
import { VisitSheet } from './visit-sheet.tsx';

function usePass(id: string) {
  return useQuery({
    queryKey: ['passes', id],
    queryFn: ({ signal }) => fetchPass(id, signal),
  });
}

/** Whether the form for a new pass led here. Not when one comes back to the page or loads it again. */
function useIsNew(): boolean {
  const { state } = useLocation() as { readonly state: { readonly isNew?: boolean } | null };
  const cameBy: string = useNavigationType();
  const [isNew] = useState(state?.isNew === true && cameBy !== 'POP');
  return isNew;
}

function linkOf({ linkToken }: PassDetails): string | null {
  return linkToken === null ? null : visitorLink(linkToken);
}

/** One pass of a member's lot, right after it was made and later on. */
export function PassPage() {
  const { id = '' } = useParams();
  const pass = usePass(id);
  const isNew = useIsNew();
  return (
    <Screen
      title={pass.data === undefined ? 'Gate pass' : visitedStatusOf(pass.data).title}
      kicker={pass.data === undefined ? undefined : `${typeName(pass.data)} · ${pass.data.lotName}`}
      back={{ to: '/passes', name: 'passes' }}
    >
      <Loaded query={pass}>
        {(loaded) => (
          <Columns
            first={
              <>
                {loaded.status === 'waiting_approval' ? (
                  <Note>Your HOA Admin has to approve this pass before it starts.</Note>
                ) : null}
                {loaded.rejectionReason === null ? null : (
                  <Warning>{`Your HOA Admin said: ${loaded.rejectionReason}`}</Warning>
                )}
                <Ticket
                  pass={loaded}
                  link={linkOf(loaded)}
                  stamp={visitedStatusOf(loaded)}
                  isNew={isNew}
                />
              </>
            }
          >
            <VisitSheet pass={loaded} />
            {loaded.linkToken === null ? null : (
              <ActionArea>
                <ShareLink pass={loaded} link={visitorLink(loaded.linkToken)} />
              </ActionArea>
            )}
          </Columns>
        )}
      </Loaded>
    </Screen>
  );
}

/** One pass for any lot, as an HOA Admin sees it. */
export function LotPassPage() {
  const { id = '' } = useParams();
  const pass = usePass(id);
  const isNew = useIsNew();
  return (
    <DeskPage
      title={pass.data === undefined ? 'Gate pass' : visitedStatusOf(pass.data).title}
      summary={pass.data === undefined ? '' : `${typeName(pass.data)} · ${pass.data.lotName}`}
      {...(pass.data === undefined
        ? {}
        : {
            back: {
              to: `/gate-passes/lots/${String(pass.data.lotId)}`,
              name: `passes for ${pass.data.lotName}`,
            },
          })}
    >
      <Loaded query={pass}>
        {(loaded) => (
          <div className={styles.column}>
            <Columns
              first={
                <>
                  {loaded.status === 'waiting_approval' ? (
                    <Note>
                      This pass has to be approved before it starts. It is in the list on{' '}
                      <Link to="/gate-passes">Gate passes</Link>.
                    </Note>
                  ) : null}
                  {loaded.rejectionReason === null ? null : (
                    <Warning>{`An admin said: ${loaded.rejectionReason}`}</Warning>
                  )}
                  <Ticket
                    pass={loaded}
                    link={linkOf(loaded)}
                    stamp={visitedStatusOf(loaded)}
                    isNew={isNew}
                  />
                  {loaded.linkToken === null ? null : (
                    <ShareLink pass={loaded} link={visitorLink(loaded.linkToken)} />
                  )}
                </>
              }
            >
              <VisitSheet pass={loaded} />
            </Columns>
          </div>
        )}
      </Loaded>
    </DeskPage>
  );
}
