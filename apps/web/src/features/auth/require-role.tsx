import { useQuery } from '@tanstack/react-query';
import { Navigate, Outlet } from 'react-router';
import { Desk, type MenuItem } from '../../components/desk.tsx';
import type { Me } from './auth-api.ts';
import { SignOutButton } from './sign-out-button.tsx';
import { meQuery } from './use-me.ts';

const PRODUCT_OWNER_MENU: readonly MenuItem[] = [{ to: '/hoas', label: 'HOAs' }];
const HOA_ADMIN_MENU: readonly MenuItem[] = [
  { to: '/requests', label: 'Join requests' },
  { to: '/members', label: 'Members' },
  { to: '/lots', label: 'Lots' },
  { to: '/guards-and-admins', label: 'Guards and admins' },
  { to: '/audit-trail', label: 'Audit trail' },
];

/** The first page of someone's role. There is none for a person no HOA has let in. */
export function firstPage(me: Me): string | null {
  if (me.isProductOwner) {
    return '/hoas';
  }
  if (me.membership === null) {
    return null;
  }
  return me.membership.role === 'hoa_admin' ? '/requests' : '/account';
}

/**
 * The pages of one role, in their frame. Anyone else is sent to their own
 * first page. This only decides what to draw: the backend checks the role
 * again on every request. Sits under `RequireSignIn`, which has loaded who
 * is signed in.
 */
export function RequireRole({ only }: { readonly only: 'product_owner' | 'hoa_admin' }) {
  const { data: me } = useQuery(meQuery);
  if (only === 'product_owner' && me?.isProductOwner === true) {
    return (
      <Desk
        kicker="Product Owner"
        organisation="HOA Hub"
        menu={PRODUCT_OWNER_MENU}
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
        menu={HOA_ADMIN_MENU}
        foot={<SignOutButton />}
      >
        <Outlet />
      </Desk>
    );
  }
  return <Navigate to="/" replace />;
}
