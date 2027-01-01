import { useQuery } from '@tanstack/react-query';
import { DeskPage } from '../components/desk.tsx';
import { Screen } from '../components/screen.tsx';
import { hasFeature, meQuery } from '../features/auth/use-me.ts';
import { NewsList } from '../features/gate-pass/news-list.tsx';

/** What someone was told: on a phone screen for a member, at the desk for the admins. */
export function NotificationsPage() {
  const { data: me } = useQuery(meQuery);
  if (me?.membership?.role === 'hoa_member') {
    return (
      <Screen
        title="Notifications"
        back={
          hasFeature(me, 'gate_passes')
            ? { to: '/passes', name: 'passes' }
            : { to: '/bills', name: 'bills' }
        }
      >
        <NewsList passesAt="/passes" />
      </Screen>
    );
  }
  return (
    <DeskPage
      title="Notifications"
      summary={
        hasFeature(me, 'gate_passes')
          ? 'What happened at your gates and with your own passes.'
          : 'What you were told in the app.'
      }
    >
      <NewsList passesAt="/gate-passes" />
    </DeskPage>
  );
}
