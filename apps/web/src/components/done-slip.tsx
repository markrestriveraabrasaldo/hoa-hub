import { createContext, type ReactNode, use, useEffect, useMemo, useState } from 'react';
import { Button } from './button.tsx';
import styles from './done-slip.module.css';
import { Confirmation } from './slip.tsx';

/** Long enough to read two short sentences. */
const SHOWN_MS = 8_000;

const SayDone = createContext<(text: string) => void>(() => {
  // Outside `DoneSlips` there is nowhere to say it.
});

/**
 * Says that something worked when nothing near the button shows it, because
 * its form has closed or the page has changed. A form that stays open says it
 * itself, with a `Confirmation`.
 */
export function useSayDone(): (text: string) => void {
  return use(SayDone);
}

/** The slip that `useSayDone` puts on top of the pages inside it. */
export function DoneSlips({ children }: { readonly children: ReactNode }) {
  // An object, so the same words twice are two messages.
  const [said, setSaid] = useState<{ readonly text: string } | null>(null);
  const say = useMemo(
    () => (text: string) => {
      setSaid({ text });
    },
    [],
  );
  useEffect(() => {
    if (said === null) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setSaid(null);
    }, SHOWN_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [said]);

  return (
    <SayDone value={say}>
      {children}
      {said === null ? null : (
        <div className={styles.place}>
          <Confirmation>{said.text}</Confirmation>
          <Button
            kind="secondary"
            label="Close this message"
            onPress={() => {
              setSaid(null);
            }}
          >
            Close
          </Button>
        </div>
      )}
    </SayDone>
  );
}
