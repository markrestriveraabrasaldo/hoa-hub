import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loaded } from '../../components/loaded.tsx';
import { Pager } from '../../components/rows.tsx';
import { newPostsQuery } from '../../hooks/use-new-posts.ts';
import { fetchPosts, POSTS_A_PAGE, type PostPage } from './announcements-api.ts';
import styles from './announcements.module.css';
import { NoPosts, PostCard } from './post-parts.tsx';
import { PostSearch, usePostSearch } from './post-search.tsx';

/**
 * The server says "new" only the first time a post is listed. While the list
 * stays open, a second load, such as after coming back to the app, keeps the mark.
 */
function withMarksOf(before: PostPage | undefined, loaded: PostPage): PostPage {
  const wasNew = new Set(before?.items.filter(({ isNew }) => isNew).map(({ id }) => id));
  return {
    ...loaded,
    items: loaded.items.map((post) => (wasNew.has(post.id) ? { ...post, isNew: true } : post)),
  };
}

/**
 * The notice board of a member or a guard: what the HOA office posted, the
 * pinned one first and then the newest, 10 at a time. What is on the screen
 * counts as seen from then on, so the number on the tab goes away.
 */
export function Board() {
  const { page, setPage, search, isSearching, onType } = usePostSearch();
  const queryClient = useQueryClient();
  const queryKey = ['announcements', 'list', 'showing', search, page];
  const posts = useQuery({
    queryKey,
    // No signal: a load that was called off has still marked the posts seen, and its answer would be lost.
    queryFn: async () => {
      const loaded = await fetchPosts('showing', page, search);
      // The server has marked them seen, so the number on the tab goes away.
      void queryClient.invalidateQueries({ queryKey: newPostsQuery.queryKey });
      return withMarksOf(queryClient.getQueryData<PostPage>(queryKey), loaded);
    },
    placeholderData: keepPreviousData,
    // Not kept after the person leaves the list: the next time nothing on it is new (add-announcements, "Seen").
    gcTime: 0,
  });
  return (
    <>
      <PostSearch posts={posts} isSearching={isSearching} onType={onType} />
      <Loaded query={posts} shape="stubs">
        {({ items, total }) => {
          const fresh = items.filter(({ isNew }) => isNew).length;
          return total === 0 && search !== '' ? (
            <p className={styles.intro}>{`No announcement has “${search}” in it.`}</p>
          ) : total === 0 ? (
            <NoPosts>
              Your HOA office has not posted anything yet. What it posts shows here.
            </NoPosts>
          ) : (
            <>
              <p className={styles.kicker}>
                {search === '' ? 'From your HOA office.' : `${String(total)} with “${search}”.`}
                {fresh === 0 ? '' : ` ${String(fresh)} new since you last looked.`}
              </p>
              <div className={styles.board}>
                {items.map((post) => (
                  <PostCard key={post.id} post={post} to={`/announcements/${String(post.id)}`} />
                ))}
              </div>
              <div className={styles.more}>
                <Pager page={page} pageSize={POSTS_A_PAGE} total={total} onPage={setPage} />
              </div>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
