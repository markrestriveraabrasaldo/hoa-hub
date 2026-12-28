import { GuardsAndAdminsPage } from '../features/auth/guards-and-admins-page.tsx';
import { GatesSheet } from '../features/gate-pass/gates-sheet.tsx';

/** The people who work for the HOA, and the gates its guards work at. */
export function GuardsAndGatesPage() {
  return <GuardsAndAdminsPage gates={<GatesSheet />} />;
}
