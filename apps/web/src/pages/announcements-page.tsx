import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';
import { BellLink } from '../components/bell-link.tsx';
import { ButtonLink } from '../components/button.tsx';
import { DeskPage } from '../components/desk.tsx';
import { WithDrawer } from '../components/drawer.tsx';
import { Screen } from '../components/screen.tsx';
import { useOpened } from '../hooks/use-opened.ts';
import { AdminBoard } from '../features/announcements/admin-board.tsx';
import { AdminPostView } from '../features/announcements/admin-post.tsx';
import { Board } from '../features/announcements/board.tsx';
import { OpenedPost } from '../features/announcements/opened-post.tsx';
import { EditPostForm, NewPostForm } from '../features/announcements/post-form.tsx';
import { OfficeDrawer, OfficeRow } from '../features/auth/hoa-office.tsx';
import { meQuery } from '../features/auth/use-me.ts';

const LIST = { to: '/announcements', name: 'announcements' } as const;

/** The announcements of the HOA: a notice board for a member or a guard, the desk for an admin. */
export function AnnouncementsPage({ part = 'showing' }: { readonly part?: 'showing' | 'ended' }) {
  const { data: me } = useQuery(meQuery);
  const role = me?.membership?.role;
  if (role === 'hoa_admin') {
    return (
      <DeskPage
        title="Announcements"
        summary="What you tell your residents and guards"
        action={<ButtonLink to="/announcements/new">New announcement</ButtonLink>}
      >
        <AdminBoard part={part} />
      </DeskPage>
    );
  }
  if (part === 'ended') {
    return <Navigate to="/announcements" replace />;
  }
  return (
    <Screen
      title="Announcements"
      kicker={me?.membership?.hoaName}
      // A guard is told nothing in the app, so has no bell.
      {...(role === 'hoa_member' ? { action: <BellLink /> } : {})}
    >
      <Board />
    </Screen>
  );
}

/** One post. Readers get it with the HOA office contact under it, for questions: nobody can answer a post. */
export function AnnouncementPage() {
  const { id = '' } = useParams();
  const { data: me } = useQuery(meQuery);
  const opened = useOpened<'office'>();
  const hoaName = me?.membership?.hoaName ?? '';
  if (me?.membership?.role === 'hoa_admin') {
    return (
      <DeskPage
        title="Announcement"
        summary="As your residents and guards see it, and what only admins know"
        back={LIST}
      >
        <AdminPostView id={id} hoaName={hoaName} />
      </DeskPage>
    );
  }
  return (
    <Screen title="Announcement" back={LIST}>
      <WithDrawer
        beside={opened.item === 'office' ? <OfficeDrawer onClose={opened.close} /> : null}
      >
        <OpenedPost id={id} hoaName={hoaName}>
          <OfficeRow
            title="Questions?"
            isOpen={opened.item === 'office'}
            onOpen={(button) => {
              opened.show('office', button);
            }}
          />
        </OpenedPost>
      </WithDrawer>
    </Screen>
  );
}

/** Writing a post, for the admins of the HOA. Anyone else is sent to the list. */
export function NewAnnouncementPage() {
  const { data: me } = useQuery(meQuery);
  if (me?.membership?.role !== 'hoa_admin') {
    return <Navigate to="/announcements" replace />;
  }
  return (
    <DeskPage title="New announcement" summary="It goes out as soon as you post it" back={LIST}>
      <NewPostForm hoaName={me.membership.hoaName} />
    </DeskPage>
  );
}

export function EditAnnouncementPage() {
  const { id = '' } = useParams();
  const { data: me } = useQuery(meQuery);
  if (me?.membership?.role !== 'hoa_admin') {
    return <Navigate to={`/announcements/${id}`} replace />;
  }
  return (
    <DeskPage
      title="Edit announcement"
      summary="Readers see that it was edited, and when"
      back={{ to: `/announcements/${id}`, name: 'the announcement' }}
    >
      <EditPostForm id={id} />
    </DeskPage>
  );
}
