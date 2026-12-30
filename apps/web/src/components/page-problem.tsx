import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import styles from './page-problem.module.css';
import { Problem } from './problem.tsx';

/** One thing that a page loads. `error` is what trying again may solve. */
interface Part {
  readonly error: Error | null;
  readonly busy: boolean;
  readonly retry: () => unknown;
}

interface Page {
  readonly report: (id: string, part: Part | null) => void;
  /** Nothing on the page could load. */
  readonly isWhole: boolean;
  /** The page says it once for all its parts, so each of them says nothing. */
  readonly isShared: boolean;
}

const PageParts = createContext<Page>({
  report: () => undefined,
  isWhole: false,
  isShared: false,
});

/**
 * Around what a page shows under its title. When nothing on it could load, it
 * says so once, with one way to try again, instead of once for each list.
 */
export function PageProblem({ children }: { readonly children: ReactNode }) {
  const [parts, setParts] = useState<ReadonlyMap<string, Part>>(new Map());
  const report = useCallback((id: string, part: Part | null) => {
    setParts((before) => {
      const after = new Map(before);
      if (part === null) {
        after.delete(id);
      } else {
        after.set(id, part);
      }
      return after;
    });
  }, []);
  const all = [...parts.values()];
  const error = all[0]?.error ?? null;
  const isWhole = all.length > 0 && all.every((part) => part.error !== null);
  const isShared = isWhole && all.length > 1;
  const page = useMemo(() => ({ report, isWhole, isShared }), [report, isWhole, isShared]);
  return (
    <PageParts value={page}>
      {isShared && error !== null ? (
        // What comes after it on the page is hidden. It stays there, so that it can load.
        <div className={styles.shared}>
          <Problem
            isWhole
            error={error}
            busy={all.some(({ busy }) => busy)}
            onRetry={() => {
              for (const { retry } of all) {
                retry();
              }
            }}
          />
        </div>
      ) : null}
      {children}
    </PageParts>
  );
}

/** Tells the page how one of its parts is doing. Gives back what the page already says for it. */
export function usePagePart({ error, busy, retry }: Part) {
  const id = useId();
  const { report, isWhole, isShared } = use(PageParts);
  useEffect(() => {
    report(id, { error, busy, retry });
  }, [report, id, error, busy, retry]);
  useEffect(
    () => () => {
      report(id, null);
    },
    [report, id],
  );
  return { isWhole, isShared };
}
