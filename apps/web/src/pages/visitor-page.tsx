import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { Sheet } from '../components/desk.tsx';
import { Loaded } from '../components/loaded.tsx';
import { Screen } from '../components/screen.tsx';
import { Note } from '../components/slip.tsx';
import { StateMessage } from '../components/state-message.tsx';
import { openVisitorPass, type VisitorPass } from '../features/gate-pass/passes-api.ts';
import { Ticket } from '../features/gate-pass/ticket.tsx';
import { ApiError } from '../lib/api-client.ts';
import { tokenFromHash, visitorLink } from '../lib/link-token.ts';
import styles from './visitor-page.module.css';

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
      title={isWaiting ? 'Waiting for approval' : 'Show this at the gate'}
      kicker={pass.data === undefined ? undefined : `${pass.data.hoaName} · No sign-in needed`}
    >
      <Loaded query={pass}>
        {(loaded) => (
          <>
            {isWaiting ? (
              <Note>
                An admin has to approve this pass first. Open this link again before you go.
              </Note>
            ) : null}
            <Ticket pass={loaded} link={visitorLink(token)} />
            <Note>Bring a valid ID for every person. The guard checks each one.</Note>
            {isWaiting ? null : <HowToGetThere token={token} gates={loaded.gates} />}
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function HowToGetThere({ token, gates }: { readonly token: string } & Pick<VisitorPass, 'gates'>) {
  // The map engine is large, and at the gate the ticket matters more: it shows first, and stays when the map can't load.
  const way = useQuery({
    queryKey: ['visitor-way'],
    queryFn: () => import('../features/map/visitor-way.tsx'),
    structuralSharing: false,
    staleTime: Infinity,
  });
  return (
    <Sheet title="How to get there">
      {gates.length === 0 ? null : <p className={styles.gates}>Use {EITHER.format(gates)}.</p>}
      <Loaded query={way}>{({ VisitorWay }) => <VisitorWay token={token} />}</Loaded>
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
