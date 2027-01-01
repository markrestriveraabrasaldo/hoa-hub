import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Warning } from '../../components/slip.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { lookAtStopLink, stopEmails } from './announcements-api.ts';
import styles from './announcements.module.css';

/**
 * Where the link at the end of an Important email leads: `/stop-emails#<token>`.
 * Nobody is signed in here. The token sits after the `#`, which is never sent
 * to a server, and goes to the backend in the body of a request (SEC-7).
 * Opening the page changes nothing: only the button stops the emails.
 */
export function StopEmailsPage() {
  // Read once. The address keeps it, so that loading the page again still works.
  const [token] = useState(() => window.location.hash.slice(1));
  const link = useQuery({
    queryKey: ['announcements', 'stop-link', token],
    queryFn: () => lookAtStopLink(token),
    enabled: token !== '',
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });
  const stop = useMutation({ mutationFn: () => stopEmails(token) });
  const hoaName = stop.data?.hoaName ?? link.data?.hoaName;
  const isStopped = stop.data?.isStopped ?? link.data?.isStopped ?? false;
  const problem = token === '' ? new ApiError('link_not_working', NOT_WORKING) : link.error;

  if (problem !== null) {
    return (
      <main className={styles.stop}>
        <h1>{isTooMany(problem) ? 'Try again later' : 'This link does not work'}</h1>
        <p>
          {problem instanceof ApiError
            ? problem.message
            : 'Something went wrong. Please try again.'}
        </p>
        <p className={styles.small}>
          You can also sign in and turn these emails off on your Account page.
        </p>
        <ButtonLink to="/sign-in" kind="secondary">
          Sign in
        </ButtonLink>
      </main>
    );
  }
  if (hoaName === undefined) {
    return (
      <main className={styles.stop} aria-busy="true">
        <p className={styles.small}>Checking the link…</p>
      </main>
    );
  }
  return (
    <main className={styles.stop}>
      <p className={styles.hoaName}>{hoaName}</p>
      {isStopped ? (
        <>
          <h1>These emails are stopped.</h1>
          <p>
            {hoaName} no longer emails you its Important announcements. You still see every
            announcement in the app.
          </p>
          <p className={styles.small}>
            Changed your mind? Sign in and turn them on again on your Account page.
          </p>
          <ButtonLink to="/sign-in" kind="secondary">
            Open the app
          </ButtonLink>
        </>
      ) : (
        <>
          <h1>Stop the emails about Important announcements?</h1>
          <p>
            {hoaName} will no longer email you when it marks an announcement Important. You still
            see every announcement in the app.
          </p>
          {stop.error === null ? null : (
            <Warning>
              {stop.error instanceof ApiError
                ? stop.error.message
                : 'Something went wrong. Please try again.'}
            </Warning>
          )}
          <Button
            busy={stop.isPending}
            onPress={() => {
              stop.mutate();
            }}
          >
            Stop these emails
          </Button>
          <p className={styles.small}>
            Emails about your passes and payments stay as they are. No sign-in is needed here.
          </p>
        </>
      )}
    </main>
  );
}

const NOT_WORKING = 'This link does not work. Use the link in your newest email.';

function isTooMany(problem: Error): boolean {
  return problem instanceof ApiError && problem.code === 'too_many_link_tries';
}
