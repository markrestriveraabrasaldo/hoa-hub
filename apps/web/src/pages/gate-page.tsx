import { useQuery } from '@tanstack/react-query';
import { Sheet } from '../components/desk.tsx';
import { Screen } from '../components/screen.tsx';
import { StateMessage } from '../components/state-message.tsx';
import { hasFeature, meQuery } from '../features/auth/use-me.ts';
import { GatePage } from '../features/gate-pass/gate-page.tsx';
import { WayToLot } from './way-to-lot.tsx';

/** Where a guard checks passes, with the way to the lot once the visitor is in. */
export function GateWithMapPage() {
  const { data: me } = useQuery(meQuery);
  if (!hasFeature(me, 'gate_passes')) {
    return (
      <Screen title="Gate">
        <StateMessage kind="waiting" title="No gate work here now">
          {me?.membership?.hoaName} is not using gate passes in the app. Ask an HOA Admin if you
          have a question.
        </StateMessage>
      </Screen>
    );
  }
  return <GatePage WayIn={WayAfterCheckIn} />;
}

function WayAfterCheckIn({ requestKey }: { readonly requestKey: string }) {
  return (
    <Sheet title="How to get there">
      <WayToLot>{({ GuardWay }) => <GuardWay checkInKey={requestKey} />}</WayToLot>
    </Sheet>
  );
}
