import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Sheet } from '../components/desk.tsx';
import { Loaded } from '../components/loaded.tsx';
import { Columns, Screen } from '../components/screen.tsx';
import { SmallPrint } from '../components/small-print.tsx';
import { Note } from '../components/slip.tsx';
import { StateMessage } from '../components/state-message.tsx';
import { openVisitorPass, type VisitorPass } from '../features/gate-pass/passes-api.ts';
import { Ticket } from '../features/gate-pass/ticket.tsx';
import { ApiError } from '../lib/api-client.ts';
import { tokenFromHash, visitorLink } from '../lib/link-token.ts';
import styles from './visitor-page.module.css';
import { WayToLot } from './way-to-lot.tsx';

/** What the backend says of a token that is no good, or that no link of ours could hold. */
const NOT_A_LINK = ['visitor_link_expired', 'invalid_input'];
const EITHER = new Intl.ListFormat('en', { type: 'disjunction' });

/** Where the link of a pass leads, without signing in: the pass, and the way from the gate to the lot. */
export function VisitorPage() {
  const token = tokenFromHash(useLocation().hash);
  // A key, so a second link opened in the same tab starts fresh.
  return token === null ? <Ended /> : <OpenedLink key={token} token={token} />;
}

function OpenedLink({ token }: { readonly token: string }) {
  const pass = useQuery({
    queryKey: ['visitor-pass', token],
    queryFn: () => openVisitorPass(token),
  });
  // Also when the pass was there before, and it ended since.
  if (pass.error instanceof ApiError && NOT_A_LINK.includes(pass.error.code)) {
    return <Ended />;
  }
  const isWaiting = pass.data?.status === 'waiting_approval';
  return (
    <Screen
      isOpen
      title={isWaiting ? 'Waiting for approval' : 'Show this at the gate'}
      kicker={pass.data === undefined ? undefined : `${pass.data.hoaName} · No sign-in needed`}
    >
      <Loaded query={pass}>
        {(loaded) => (
          <Columns
            first={
              <>
                {isWaiting ? (
                  <Note>
                    An admin has to approve this pass first. Open this link again before you go.
                  </Note>
                ) : loaded.pausedAt === null ? null : (
                  <Note>
                    This pass is paused. Ask the person who sent it to turn it on before you go.
                  </Note>
                )}
                <Ticket pass={loaded} link={visitorLink(token)} />
                <Note>Bring a valid ID for every person. The guard checks each one.</Note>
              </>
            }
          >
            {isWaiting || loaded.pausedAt !== null ? null : (
              <HowToGetThere token={token} gates={loaded.gates} />
            )}
          </Columns>
        )}
      </Loaded>
      <SmallPrint inNewTab />
    </Screen>
  );
}

function HowToGetThere({ token, gates }: { readonly token: string } & Pick<VisitorPass, 'gates'>) {
  return (
    <Sheet title="How to get there">
      {gates.length === 0 ? null : <p className={styles.gates}>Use {EITHER.format(gates)}.</p>}
      <WayToLot>{({ VisitorWay }) => <VisitorWay token={token} />}</WayToLot>
    </Sheet>
  );
}

/** The same for every link that does not work. It says nothing about an HOA. */
function Ended() {
  return (
    <Screen title="HOA Hub">
      <StateMessage kind="refused" title="This pass has ended">
        Ask the person you are visiting for a new one.
      </StateMessage>
    </Screen>
  );
}
