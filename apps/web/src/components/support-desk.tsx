import type { ReactNode } from 'react';
import { DeskPage } from './desk.tsx';
import { Note } from './slip.tsx';
import { IndexTabs } from './tabs.tsx';

/**
 * For the queries of the support view. Every load is written to the HOA's
 * audit trail, so nothing there loads again by itself, and nothing is kept
 * once it is closed.
 */
export const LOAD_ONCE = { staleTime: Infinity, gcTime: 0 };

interface SupportDeskProps {
  readonly hoaId: string;
  /** Empty while it loads. */
  readonly hoaName: string | undefined;
  readonly children: ReactNode;
}

/** The page around everything a Product Owner looks at in one HOA. */
export function SupportDesk({ hoaId, hoaName = '', children }: SupportDeskProps) {
  const home = `/hoas/${hoaId}/support`;
  return (
    <DeskPage
      title="Support view"
      summary={hoaName}
      back={{ to: `/hoas/${hoaId}`, name: hoaName === '' ? 'the HOA' : hoaName }}
    >
      <Note>Read-only. Everything you open here is recorded in this HOA’s audit trail.</Note>
      <IndexTabs
        label="Support view"
        tabs={[
          { to: home, label: 'Members' },
          { to: `${home}/payments`, label: 'Payments' },
          { to: `${home}/gate-log`, label: 'Gate log' },
          { to: `${home}/announcements`, label: 'Announcements' },
        ]}
      />
      {children}
    </DeskPage>
  );
}
