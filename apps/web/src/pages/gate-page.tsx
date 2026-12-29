import { Sheet } from '../components/desk.tsx';
import { GatePage } from '../features/gate-pass/gate-page.tsx';
import { WayToLot } from './way-to-lot.tsx';

/** Where a guard checks passes, with the way to the lot once the visitor is in. */
export function GateWithMapPage() {
  return <GatePage WayIn={WayAfterCheckIn} />;
}

function WayAfterCheckIn({ requestKey }: { readonly requestKey: string }) {
  return (
    <Sheet title="How to get there">
      <WayToLot>{({ GuardWay }) => <GuardWay checkInKey={requestKey} />}</WayToLot>
    </Sheet>
  );
}
