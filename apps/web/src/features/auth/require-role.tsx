import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router';
import { BarSays } from '../../components/bar-says.ts';
import { Desk, type MenuItem } from '../../components/desk.tsx';
import { type Tab, WithTabs } from '../../components/tabs.tsx';
import { useNewNews } from '../../hooks/use-new-news.ts';
import { useNewPosts } from '../../hooks/use-new-posts.ts';
import type { HoaFeature } from '../../lib/hoa-features.ts';
import type { Me, WaitingCounts } from './auth-api.ts';
import { hasSeveralHoas, HoaSwitcher } from './hoa-switcher.tsx';
import { SignOutButton } from './sign-out-button.tsx';
import { hasFeature, isAdminOf, meQuery, ownAccountQuery, waitingCountsQuery } from './use-me.ts';

// The Gates page of an admin, the same for an HOA and an estate.
const GATES_PAGE = '/guards-and-admins';
const NEWS_PAGE = '/announcements';

const FIRST_PAGES = {
  hoa_admin: '/requests',
  hoa_member: '/bills',
  security: '/gate',
  estate_admin: GATES_PAGE,
} as const;
// Under `tab`, the pages an admin opens most, which a phone keeps in view.
const PRODUCT_OWNER_MENU: readonly MenuItem[] = [
  // In the order they are set up: an HOA needs an area to look after.
  { to: '/estates', label: 'Estates and areas', tab: { label: 'Estates', icon: 'map' } },
  { to: '/hoas', label: 'HOAs', tab: { label: 'HOAs', icon: 'house' } },
  // The public home page, the privacy policy and the terms (add-public-pages).
  { to: '/app-pages', label: 'App and pages' },
  { to: '/product-owners', label: 'Product owners' },
];
/** Left out while the HOA has the feature off. */
interface Needing {
  readonly needs?: HoaFeature;
}
const hoaAdminMenu = (
  waiting: WaitingCounts | undefined,
  news: number,
  hasGuards: boolean,
): readonly (MenuItem & Needing)[] => [
  {
    to: '/requests',
    label: 'Join requests',
    tab: { label: 'Requests', icon: 'list' },
    count: waiting?.requests,
  },
  {
    to: '/payments',
    label: 'Payments',
    tab: { label: 'Payments', icon: 'bill' },
    count: waiting?.payments,
    needs: 'dues',
  },
  {
    to: '/gate-passes',
    label: 'Gate passes',
    tab: { label: 'Passes', icon: 'pass' },
    count: waiting?.passes,
    needs: 'gate_passes',
  },
  { to: '/map', label: 'Map', tab: { label: 'Map', icon: 'map' }, needs: 'map' },
  { to: NEWS_PAGE, label: 'Announcements', needs: 'announcements' },
  { to: '/members', label: 'Members' },
  { to: '/lots', label: 'Lots' },
  { to: '/dues', label: 'Dues', needs: 'dues' },
  // Without gate passes, only the other admins are left on that page.
  { to: GATES_PAGE, label: hasGuards ? 'Guards and gates' : 'HOA Admins' },
  { to: '/contact-details', label: 'Contact details' },
  { to: '/notifications', label: 'Notifications', count: news },
  { to: '/audit-trail', label: 'Audit trail' },
];
const estateAdminMenu = (news: number): readonly MenuItem[] => [
  { to: GATES_PAGE, label: 'Gates and guards', tab: { label: 'Gates', icon: 'gate' } },
  { to: '/gate-log', label: 'Gate log', tab: { label: 'Gate log', icon: 'list' } },
  { to: '/notifications', label: 'Notifications', count: news },
  { to: '/audit-trail', label: 'Audit trail' },
];
// "Announcements" does not fit on a tab, so the tab says News.
const NEWS_TAB: Tab & Needing = {
  to: NEWS_PAGE,
  label: 'News',
  icon: 'megaphone',
  needs: 'announcements',
};
const MEMBER_TABS: readonly (Tab & Needing)[] = [
  { to: '/passes', label: 'Passes', icon: 'pass', needs: 'gate_passes' },
  { to: '/bills', label: 'Bills', icon: 'bill', needs: 'dues' },
  NEWS_TAB,
  { to: '/map', label: 'Map', icon: 'map', needs: 'map' },
  { to: '/account', label: 'Account', icon: 'person' },
];
const GUARD_TABS: readonly (Tab & Needing)[] = [
  { to: '/gate', label: 'Gate', icon: 'gate', needs: 'gate_passes' },
  { to: '/today', label: 'Today', icon: 'list', needs: 'gate_passes' },
  NEWS_TAB,
  { to: '/map', label: 'Map', icon: 'map', needs: 'map' },
  { to: '/account', label: 'Account', icon: 'person' },
];

// An estate has no map and no announcements.
const ESTATE_GUARD_TABS = GUARD_TABS.filter(({ to }) => to !== '/map' && to !== NEWS_PAGE);

/** In place of the name of the HOA, for someone who can change it. */
function barOf(me: Me | undefined): { readonly bar?: ReactNode } {
  return hasSeveralHoas(me) ? { bar: <HoaSwitcher /> } : {};
}

/** What is left of a menu or of tabs in this person's HOA. */
function shownTo<T extends Needing>(me: Me | undefined, items: readonly T[]): readonly T[] {
  return items.filter(({ needs }) => needs === undefined || hasFeature(me, needs));
}

/** The first page of someone's role. There is none for a person nobody has let in. */
export function firstPage(me: Me): string | null {
  if (me.isProductOwner) {
    return '/estates';
  }
  const role = me.membership?.role ?? me.estate?.role;
  if (role === 'hoa_member' && !hasFeature(me, 'dues')) {
    // The account is always there.
    return shownTo(me, MEMBER_TABS)[0]?.to ?? '/account';
  }
  return role === undefined ? null : FIRST_PAGES[role];
}

/**
 * The pages of one role, in their frame. Anyone else is sent to their own
 * first page. This only decides what to draw: the backend checks the role
 * again on every request. Sits under `RequireSignIn`, which has loaded who
 * is signed in.
 */
export function RequireRole({
  only,
}: {
  readonly only: 'product_owner' | 'hoa_admin' | 'estate_admin' | 'hoa_member' | 'security';
}) {
  const { data: me } = useQuery(meQuery);
  // Its frame draws before this is there, and also without it.
  const { data: account } = useQuery({ ...ownAccountQuery, enabled: isAdminOf(me) });
  const { data: waiting } = useQuery({
    ...waitingCountsQuery,
    enabled: me?.membership?.role === 'hoa_admin',
  });
  const news = useNewNews(
    me?.membership?.role === 'hoa_admin' || me?.estate?.role === 'estate_admin',
  );
  const person = { to: '/account', name: account?.name, email: account?.email };
  if (only === 'product_owner' && me?.isProductOwner === true) {
    return (
      <Desk
        kicker="Product Owner"
        organisation="HOA Hub"
        menu={PRODUCT_OWNER_MENU}
        person={person}
        foot={<SignOutButton />}
      >
        <Outlet />
      </Desk>
    );
  }
  if (only === 'hoa_admin' && me?.membership?.role === 'hoa_admin') {
    return (
      <Desk
        kicker="HOA Admin"
        organisation={me.membership.hoaName}
        {...barOf(me)}
        menu={shownTo(me, hoaAdminMenu(waiting, news, hasFeature(me, 'gate_passes')))}
        person={person}
        foot={<SignOutButton />}
      >
        <Outlet />
      </Desk>
    );
  }
  if (only === 'estate_admin' && me?.estate?.role === 'estate_admin') {
    return (
      <Desk
        kicker="Estate Admin"
        organisation={me.estate.estateName}
        menu={estateAdminMenu(news)}
        note="You see only the estate’s gates. No HOA members, dues or maps."
        person={person}
        foot={<SignOutButton />}
      >
        <Outlet />
      </Desk>
    );
  }
  // `MemberTabs` draws the frame of these two.
  const role = me?.membership?.role ?? me?.estate?.role;
  if ((only === 'hoa_member' || only === 'security') && role === only) {
    return <Outlet />;
  }
  return <Navigate to="/" replace />;
}

/** Pages of a feature that the HOA can have off. Then they are not there, and the person goes to their first page. */
export function RequireFeature({ needs }: { readonly needs: HoaFeature }) {
  const { data: me } = useQuery(meQuery);
  return hasFeature(me, needs) ? <Outlet /> : <Navigate to="/" replace />;
}

/** The tabs or the side menu of a member or a guard, around the pages they lead to. Nobody else gets them. */
export function MemberTabs({
  isSubPage = false,
}: {
  /** For the pages reached by Back, which have no tabs on a phone. */
  readonly isSubPage?: boolean;
}) {
  const { data: me } = useQuery(meQuery);
  const { data: account } = useQuery({ ...ownAccountQuery, enabled: me !== undefined });
  const shown = me === undefined ? undefined : tabsOf(me);
  // How many posts are new to them, on the News tab.
  const newPosts = useNewPosts(shown?.some(({ to }) => to === NEWS_PAGE) === true);
  const tabs = shown?.map((tab) =>
    tab.to === NEWS_PAGE && newPosts > 0 ? { ...tab, count: newPosts } : tab,
  );
  return tabs === undefined ? (
    <Outlet />
  ) : (
    <WithTabs
      kicker={me?.membership?.role === 'hoa_member' ? 'HOA Member' : 'Security'}
      organisation={me?.membership?.hoaName ?? me?.estate?.estateName ?? ''}
      {...barOf(me)}
      tabs={tabs}
      person={{ to: '/account', name: account?.name }}
      isSubPage={isSubPage}
    >
      <BarSays value={saidByBar(me)}>
        <Outlet />
      </BarSays>
    </WithTabs>
  );
}

/** The lines above the titles of their pages that the bar has already. */
function saidByBar(me: Me | undefined): readonly string[] {
  const open = me?.places.find(({ hoaId }) => hoaId === me.membership?.hoaId);
  return open === undefined || !hasSeveralHoas(me) ? [] : [open.hoaName, open.lotName ?? ''];
}

function tabsOf(me: Me): readonly Tab[] | undefined {
  const { membership, estate } = me;
  if (estate?.role === 'security') {
    return ESTATE_GUARD_TABS;
  }
  if (membership?.role === 'security') {
    return shownTo(me, GUARD_TABS);
  }
  return membership?.role === 'hoa_member' ? shownTo(me, MEMBER_TABS) : undefined;
}

/** A page for the admins of an HOA and of an estate, in the frame of theirs. */
export function RequireAdmin() {
  const { data: me } = useQuery(meQuery);
  return <RequireRole only={me?.estate?.role === 'estate_admin' ? 'estate_admin' : 'hoa_admin'} />;
}

/** The frame of an admin or a Product Owner, for a page that everyone has. The others are in `MemberTabs` already. */
export function DeskOfAdmins() {
  const { data: me } = useQuery(meQuery);
  if (me?.isProductOwner === true) {
    return <RequireRole only="product_owner" />;
  }
  return isAdminOf(me) ? <RequireAdmin /> : <Outlet />;
}

/** A page for whoever is told things: members, and the admins of an HOA and of an estate. */
export function RequireNotified() {
  const { data: me } = useQuery(meQuery);
  return me?.membership?.role === 'hoa_member' ? <MemberTabs isSubPage /> : <RequireAdmin />;
}

/** A page for everyone in an HOA, in the frame of their role. */
export function RequireHoa({
  isSubPage = false,
}: {
  /** For the pages reached by Back, which have no tabs on a phone. */
  readonly isSubPage?: boolean;
}) {
  const { data: me } = useQuery(meQuery);
  if (me?.membership === undefined || me.membership === null) {
    return <Navigate to="/" replace />;
  }
  return me.membership.role === 'hoa_admin' ? (
    <RequireRole only="hoa_admin" />
  ) : (
    <MemberTabs isSubPage={isSubPage} />
  );
}
