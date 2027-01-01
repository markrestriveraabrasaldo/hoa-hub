import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button, ButtonLink } from '../../components/button.tsx';
import { Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { formatDay } from '../../lib/dates.ts';
import { generalError } from '../../lib/form.ts';
import { endLine } from './admin-board.tsx';
import {
  deletePost,
  endPost,
  fetchPost,
  pinPost,
  type Post,
  showPostAgain,
} from './announcements-api.ts';
import styles from './announcements.module.css';
import { PostLetter, readerRows } from './post-parts.tsx';

/** One post as an admin of the HOA sees it: as its readers do, with what only admins know and can do. */
export function AdminPostView({ id, hoaName }: { readonly id: string; readonly hoaName: string }) {
  const post = useQuery({
    queryKey: ['announcements', 'post', id],
    queryFn: ({ signal }) => fetchPost(id, signal),
  });
  return (
    <Loaded query={post} shape="statement">
      {(loaded) => (
        <Sheets>
          <div>
            <PostLetter post={loaded} hoaName={hoaName} />
          </div>
          <Sheet title="About this post">
            <About post={loaded} />
          </Sheet>
        </Sheets>
      )}
    </Loaded>
  );
}

function About({ post }: { readonly post: Post }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [asksToDelete, setAsksToDelete] = useState(false);
  const { admin, id } = post;
  const seenBy = admin?.seenBy ?? null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['announcements'] });
  const change = useMutation({
    mutationFn: (what: 'pin' | 'unpin' | 'end' | 'show') => {
      switch (what) {
        case 'pin':
          return pinPost(id, true);
        case 'unpin':
          return pinPost(id, false);
        case 'end':
          return endPost(id);
        case 'show':
        default:
          return showPostAgain(id);
      }
    },
    // Also after a refusal, which can mean that what is on the screen is old.
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: () => deletePost(id),
    onSuccess: async () => {
      await navigate('/announcements', { replace: true });
      await refresh();
    },
  });
  const warning = generalError(change.error ?? remove.error, []);
  const hasEnded = admin?.hasEnded === true;
  // One whose end date has passed needs a new date first, which is an edit.
  const canShowAgain = hasEnded && !admin.endDatePassed;
  const press = (what: 'pin' | 'unpin' | 'end' | 'show') => () => {
    remove.reset();
    change.mutate(what);
  };

  return (
    <>
      <Leaders
        items={[
          ...readerRows(post),
          { label: 'Important', value: post.isImportant ? 'Yes, emailed' : 'No' },
          { label: 'Posted by', value: admin?.postedBy ?? 'An admin' },
          hasEnded
            ? { label: 'Ended', value: endedText(post) }
            : {
                label: 'Shown until',
                value: post.endsOn === null ? 'No end date' : formatDay(post.endsOn),
              },
          {
            label: 'Seen by',
            value:
              seenBy === null
                ? 'Not counted'
                : `${String(seenBy.seen)} of ${String(seenBy.readers)}`,
          },
        ]}
      />
      {seenBy === null ? (
        <p className={styles.hint}>
          Fewer than 5 residents live there. A count would tell you who has read it.
        </p>
      ) : null}
      {hasEnded ? (
        <p className={styles.hint}>
          Ended. Only admins see it now.
          {canShowAgain ? '' : ' To show it again, edit it and choose a new end date, or none.'}
        </p>
      ) : null}
      {warning === null ? null : <Warning>{warning}</Warning>}
      {asksToDelete ? (
        <div className={styles.actions}>
          <AskFirst
            question="Delete this announcement?"
            yes="Delete"
            busy={remove.isPending}
            onYes={() => {
              change.reset();
              remove.mutate();
            }}
            onNo={() => {
              setAsksToDelete(false);
            }}
          >
            <p className={styles.hint}>
              It is gone for everyone, with its photo. Emails already sent stay in inboxes. To only
              take it off the list, end it instead.
            </p>
          </AskFirst>
        </div>
      ) : (
        <div className={styles.actions}>
          <div className={styles.two}>
            {hasEnded ? (
              canShowAgain ? (
                <Button kind="secondary" busy={change.isPending} onPress={press('show')}>
                  Show it again
                </Button>
              ) : null
            ) : (
              <Button
                kind="secondary"
                busy={change.isPending}
                onPress={press(post.isPinned ? 'unpin' : 'pin')}
              >
                {post.isPinned ? 'Take the pin off' : 'Pin to the top'}
              </Button>
            )}
            <ButtonLink to={`/announcements/${String(id)}/edit`} kind="secondary">
              Edit
            </ButtonLink>
          </div>
          <div className={hasEnded ? undefined : styles.two}>
            {hasEnded ? null : (
              <Button kind="secondary" busy={change.isPending} onPress={press('end')}>
                End it now
              </Button>
            )}
            <Button
              kind="destructive"
              onPress={() => {
                setAsksToDelete(true);
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function endedText(post: Post): string {
  const line = endLine(post);
  return line.replace(/^Ended /, '').replace(/^./, (first) => first.toUpperCase());
}
