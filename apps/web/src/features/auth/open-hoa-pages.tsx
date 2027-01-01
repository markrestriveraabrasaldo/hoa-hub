import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSayDone } from '../../components/done-slip.tsx';
import { Screen } from '../../components/screen.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { forgetPageAfterSignIn, pageAfterSignIn } from '../../lib/after-sign-in.ts';
import { ApiError } from '../../lib/api-client.ts';
import { tellOtherTabs, useNewsFromOtherTabs } from '../../lib/other-tabs.ts';
import { hoaInAddress, withoutHoa } from '../../lib/page-hoa.ts';
import { ME_KEY } from '../../lib/query-client.ts';
import { watchTyping } from '../../lib/typed-in.ts';
import { type Me, openHoa, type OwnPlace } from './auth-api.ts';
import { ChangeHoaContext } from './open-hoa.ts';

const FIRST_PAGE = '/';

/**
 * Around all pages behind the sign-in: they are about one HOA at a time
 * (add-second-hoa, Decision 4). When another one opens, whoever did that, the
 * pages start over with nothing of the one before. `meQuery` has emptied the
 * cache by then.
 */
export function HoaPages({ me, children }: { readonly me: Me; readonly children: ReactNode }) {
  const queryClient = useQueryClient();
  const goTo = useNavigate();
  const say = useSayDone();
  const { pathname, search, hash } = useLocation();
  const open = me.membership;
  const [shown, setShown] = useState(open);
  // What someone pressed before they signed in. It was kept over Google's page.
  const [kept, setKept] = useState(pageAfterSignIn);
  // What this tab asked for, and the page to go to then. Any other change was made somewhere else.
  const [wanted, setWanted] = useState<{ readonly hoaId: number; readonly page: string } | null>(
    null,
  );

  const opening = useMutation({
    mutationFn: async ({ place, page }: { place: OwnPlace; page: string }) => {
      await openHoa(place.hoaId);
      setWanted({ hoaId: place.hoaId, page });
      await queryClient.refetchQueries({ queryKey: ME_KEY });
      const now = queryClient.getQueryData<Me>(ME_KEY);
      if (now?.membership?.hoaId !== place.hoaId) {
        // It is open, and the connection dropped after that. Nothing of the other one may stay.
        void queryClient.resetQueries({ queryKey: ME_KEY });
      }
      tellOtherTabs('hoa-changed');
    },
  });
  useNewsFromOtherTabs('hoa-changed', () => {
    void queryClient.invalidateQueries({ queryKey: ME_KEY });
  });
  useEffect(watchTyping, []);

  const isOther = open?.hoaId !== shown?.hoaId;
  const isOurs = wanted !== null && wanted.hoaId === open?.hoaId;
  // Nothing shows until the tab is at the page to go to.
  const target = isOther ? (isOurs ? wanted.page : FIRST_PAGE) : kept;
  if (target === `${pathname}${search}${hash}`) {
    setKept(null);
    setWanted(null);
    setShown(open);
  }
  const goToTarget = useEffectEvent((page: string) => {
    forgetPageAfterSignIn();
    void goTo(page, { replace: !isOurs });
    if (!isOther || shown === null || open === null) {
      return;
    }
    if (isOurs) {
      const as = open.role === 'hoa_admin' ? 'HOA Admin' : 'a resident';
      say(`You are in ${open.hoaName} now, as ${as}.`);
    } else if (me.places.some(({ hoaId }) => hoaId === shown.hoaId)) {
      say(`${open.hoaName} is open now, because you changed to it somewhere else.`, 'note');
    } else {
      say(`You are no longer in ${shown.hoaName}. This is ${open.hoaName}.`, 'note');
    }
  });
  useEffect(() => {
    if (target !== null) {
      goToTarget(target);
    }
  }, [target]);

  // The link of an email or a notification names its HOA.
  const named = target === null ? hoaInAddress(search) : null;
  const following = useRef<number | null>(null);
  const followLink = useEffectEvent((hoaId: number) => {
    if (following.current === hoaId) {
      return;
    }
    const page = `${pathname}${withoutHoa(search)}${hash}`;
    const place = me.places.find((one) => one.hoaId === hoaId && one.status === 'active');
    if (place === undefined || hoaId === open?.hoaId) {
      void goTo(page, { replace: true });
      return;
    }
    following.current = hoaId;
    opening.mutate(
      { place, page },
      {
        onSettled: () => {
          following.current = null;
        },
        onError: (error) => {
          // The page is one of the other HOA, so it cannot show here.
          say(`${place.hoaName} did not open. ${messageOf(error)}`, 'note');
          void goTo(FIRST_PAGE, { replace: true });
        },
      },
    );
  });
  useEffect(() => {
    if (named !== null) {
      followLink(named);
    }
  }, [named]);

  const { mutate, reset, error, isPending, variables } = opening;
  const change = useMemo(
    () => ({
      change: (place: OwnPlace) => {
        mutate({ place, page: FIRST_PAGE });
      },
      changingTo: isPending ? variables.place.hoaId : null,
      error,
      reset,
    }),
    [mutate, reset, error, isPending, variables],
  );

  if (target !== null || named !== null) {
    return (
      <Screen title="HOA Hub">
        <Waiting />
      </Screen>
    );
  }
  return (
    <ChangeHoaContext key={shown?.hoaId} value={change}>
      {children}
    </ChangeHoaContext>
  );
}

function messageOf(error: Error): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
