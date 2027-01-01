import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Leaf } from '../../components/leaf.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { LOAD_ONCE, SupportDesk } from '../../components/support-desk.tsx';
import { fetchHoaName } from '../../lib/hoa-name.ts';
import { endLine, Seen } from './admin-board.tsx';
import { fetchSupportPosts, type Post, POSTS_A_PAGE } from './announcements-api.ts';
import styles from './announcements.module.css';

/** A Product Owner's look at the announcements of one HOA, also what has ended. There is nothing to change here. */
export function SupportPostsPage() {
  const { id = '' } = useParams();
  const [page, setPage] = useState(1);
  const hoa = useQuery({
    queryKey: ['hoas', 'name', id],
    queryFn: ({ signal }) => fetchHoaName(id, signal),
  });
  const posts = useQuery({
    queryKey: ['support', id, 'announcements', page],
    queryFn: () => fetchSupportPosts(id, page),
    placeholderData: keepPreviousData,
    ...LOAD_ONCE,
  });

  return (
    <SupportDesk hoaId={id} hoaName={hoa.data?.name}>
      <Loaded query={posts} shape="stubs">
        {({ items, total }) => (
          <>
            {total === 0 ? <p className={styles.intro}>No announcements yet.</p> : null}
            <div className={styles.board}>
              {items.map((post) => (
                <SupportCard key={post.id} post={post} />
              ))}
            </div>
            <div className={styles.more}>
              <Pager page={page} pageSize={POSTS_A_PAGE} total={total} onPage={setPage} />
            </div>
          </>
        )}
      </Loaded>
    </SupportDesk>
  );
}

/** The whole post on one sheet, without its photo: the support view has no route to it. */
function SupportCard({ post }: { readonly post: Post }) {
  const { admin } = post;
  return (
    <article className={styles.post}>
      <div className={styles.head}>
        <Leaf day={post.postedOn} />
        <div className={styles.words}>
          <h2 className={styles.title}>{post.title}</h2>
        </div>
      </div>
      <p className={styles.chips}>
        {post.isPinned ? <span className={`${styles.chip} ${styles.gold}`}>Pinned</span> : null}
        <span className={styles.chip}>
          {admin?.audience === 'residents' ? 'Residents only' : 'Everyone'}
        </span>
        {post.isImportant ? <span className={styles.chip}>Important · emailed</span> : null}
        {post.hasPhoto ? <span className={styles.chip}>Has a photo</span> : null}
        {admin?.hasEnded === true ? <span className={styles.chip}>Ended</span> : null}
      </p>
      <div className={styles.body}>
        <p>{post.text}</p>
      </div>
      {admin === undefined ? null : <Seen seen={admin.seen} readers={admin.readers} />}
      <div className={styles.foot}>
        <span>
          {admin?.postedBy ?? 'An admin'} · {endLine(post)}
        </span>
      </div>
    </article>
  );
}
