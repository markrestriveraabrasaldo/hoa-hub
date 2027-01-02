import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Arrow } from '../../components/arrow.tsx';
import { ButtonLink } from '../../components/button.tsx';
import { Leaf } from '../../components/leaf.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { formatDay } from '../../lib/dates.ts';
import { type AdminPost, fetchPosts, type Post, POSTS_A_PAGE } from './announcements-api.ts';
import styles from './announcements.module.css';
import { ForWhom, NoPosts, ReaderChip } from './post-parts.tsx';
import { PostSearch, usePostSearch } from './post-search.tsx';

/** How many of the people who may see a post have seen it. A count, never names. */
export function Seen({ admin: { seenBy } }: Pick<AdminPost, 'admin'>) {
  if (seenBy === null) {
    return <p className={styles.seen}>Not counted: fewer than 5 residents live there.</p>;
  }
  const { seen, readers } = seenBy;
  const share = readers === 0 ? 0 : Math.min(100, Math.round((seen / readers) * 100));
  return (
    <p className={styles.seen}>
      <span aria-hidden="true" className={styles.track}>
        <i style={{ width: `${String(share)}%` }} />
      </span>
      <span>
        <b>{seen}</b> of <b>{readers}</b> have seen it
      </span>
    </p>
  );
}

/** When and why a post stopped showing, or until when it shows. */
export function endLine({ endsOn, admin }: Post): string {
  if (admin !== undefined && admin.endedOn !== null) {
    return `Ended by an admin on ${formatDay(admin.endedOn)}`;
  }
  if (endsOn === null) {
    return 'no end date';
  }
  return admin?.endDatePassed === true
    ? `Ended on ${formatDay(endsOn)}, its end date`
    : `shown until ${formatDay(endsOn)}`;
}

/** The posts of the HOA as its admins see them: what shows now, or what has ended. */
export function AdminBoard({ part }: { readonly part: 'showing' | 'ended' }) {
  const { page, setPage, search, isSearching, onType } = usePostSearch();
  const posts = useQuery({
    queryKey: ['announcements', 'list', part, search, page],
    queryFn: ({ signal }) => fetchPosts(part, page, search, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <IndexTabs
        label="Announcements"
        tabs={[
          { to: '/announcements', label: 'Showing now' },
          { to: '/announcements/ended', label: 'Ended' },
        ]}
      />
      <PostSearch posts={posts} isSearching={isSearching} onType={onType} />
      <Loaded query={posts} shape="stubs">
        {({ items, total }) =>
          total === 0 && search !== '' ? (
            <p className={styles.intro}>{`No announcement here has “${search}” in it.`}</p>
          ) : total === 0 ? (
            part === 'showing' ? (
              <NoPosts
                action={<ButtonLink to="/announcements/new">Write the first one</ButtonLink>}
              >
                Nothing is showing now. Tell your village about a meeting, a repair or a closed
                road.
              </NoPosts>
            ) : (
              <p className={styles.intro}>
                No post has ended yet. A post moves here after its end date, or when an admin ends
                it. Residents and guards no longer see it then.
              </p>
            )
          ) : (
            <>
              <div className={styles.board}>
                {items.map((post) => (
                  <AdminCard key={post.id} post={post} />
                ))}
              </div>
              <div className={styles.more}>
                <Pager page={page} pageSize={POSTS_A_PAGE} total={total} onPage={setPage} />
              </div>
            </>
          )
        }
      </Loaded>
    </>
  );
}

function AdminCard({ post }: { readonly post: Post }) {
  const { admin } = post;
  const ends = endLine(post);
  return (
    <Link to={`/announcements/${String(post.id)}`} className={styles.post}>
      <div className={styles.head}>
        <Leaf day={post.postedOn} />
        <div className={styles.words}>
          <h2 className={styles.title}>{post.title}</h2>
          <ForWhom post={post} isShort />
        </div>
        <Arrow points="on" />
      </div>
      <p className={styles.chips}>
        {post.isPinned ? <span className={`${styles.chip} ${styles.gold}`}>Pinned</span> : null}
        <ReaderChip admin={admin} />
        {post.isImportant ? <span className={styles.chip}>Important · emailed</span> : null}
        {post.hasPhoto ? <span className={styles.chip}>Photo</span> : null}
        {post.editedOn === null ? null : <span className={styles.chip}>Edited</span>}
      </p>
      {admin === undefined ? null : <Seen admin={admin} />}
      <div className={styles.foot}>
        <span>
          {admin?.hasEnded === true ? ends : `${admin?.postedBy ?? 'An admin'} · ${ends}`}
        </span>
      </div>
    </Link>
  );
}
