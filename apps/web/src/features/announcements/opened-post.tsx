import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Loaded } from '../../components/loaded.tsx';
import { newPostsQuery } from '../../hooks/use-new-posts.ts';
import { fetchPost } from './announcements-api.ts';
import styles from './announcements.module.css';
import { PostLetter } from './post-parts.tsx';

/**
 * One post as a member or a guard reads it. There is nothing to answer with:
 * `children` is where the HOA office contact goes, for questions.
 */
export function OpenedPost({
  id,
  hoaName,
  children,
}: {
  readonly id: string;
  readonly hoaName: string;
  readonly children?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const post = useQuery({
    queryKey: ['announcements', 'post', id],
    queryFn: async ({ signal }) => {
      const loaded = await fetchPost(id, signal);
      void queryClient.invalidateQueries({ queryKey: newPostsQuery.queryKey });
      return loaded;
    },
  });
  return (
    <Loaded query={post} shape="statement">
      {(loaded) => (
        <>
          <PostLetter post={loaded} hoaName={hoaName} />
          <div className={styles.gap} />
          {children}
        </>
      )}
    </Loaded>
  );
}
