import { useState } from 'react';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import styles from './announcements.module.css';

/** What is typed in the search over a list of posts, and the page of the list, which starts again with each word. */
export function usePostSearch() {
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  return {
    page,
    setPage,
    search,
    isSearching: typed !== '' || search !== '',
    onType: (text: string) => {
      setTyped(text);
      setPage(1);
    },
  };
}

/** Finds older posts by a word in them. Not shown over a board with nothing on it. */
export function PostSearch({
  posts: { data, isPlaceholderData },
  isSearching,
  onType,
}: {
  readonly posts: {
    readonly data: { readonly total: number } | undefined;
    readonly isPlaceholderData: boolean;
  };
  readonly isSearching: boolean;
  readonly onType: (text: string) => void;
}) {
  if (!isSearching && !isPlaceholderData && (data === undefined || data.total === 0)) {
    return null;
  }
  return (
    <div className={styles.search}>
      <TextField
        label="Search announcements"
        name="search"
        type="search"
        autoComplete="off"
        placeholder="A word, such as water"
        onType={onType}
      />
    </div>
  );
}
