import { type ReactNode, useState } from 'react';
import styles from './photo-print.module.css';
import { PhotoScreen } from './photo-screen.tsx';
import { TabIcon } from './tab-icon.tsx';

/** The tinted place where a picture or a paper lies. */
export function Tray({ children }: { readonly children: ReactNode }) {
  return <div className={styles.tray}>{children}</div>;
}

/** A picture as a print on the table. Pressing it shows it over the whole screen. */
export function PhotoPrint({
  title,
  picture,
  large,
  under,
}: {
  /** What the large one is called. */
  readonly title: string;
  readonly picture: ReactNode;
  readonly large: ReactNode;
  /** What to compare the large one with. */
  readonly under?: ReactNode;
}) {
  const [isLarge, setIsLarge] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="See it larger"
        className={styles.print}
        onClick={() => {
          setIsLarge(true);
        }}
      >
        {picture}
        <span className={styles.larger}>
          <TabIcon name="larger" />
        </span>
      </button>
      {isLarge ? (
        <PhotoScreen
          title={title}
          close="Close"
          onClose={() => {
            setIsLarge(false);
          }}
        >
          {large}
          {under}
        </PhotoScreen>
      ) : null}
    </>
  );
}
