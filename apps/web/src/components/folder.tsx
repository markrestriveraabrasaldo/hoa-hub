import type { ReactNode } from 'react';
import styles from './folder.module.css';
import { TabIcon } from './tab-icon.tsx';

interface FolderProps {
  readonly title: string;
  /** For what belongs together only because it has no folder of its own. */
  readonly isLoose?: boolean;
  readonly children: ReactNode;
}

/** A paper folder: its name on the tab, and what is in it on the sheet. */
export function Folder({ title, isLoose = false, children }: FolderProps) {
  return (
    <section className={isLoose ? `${styles.folder} ${styles.loose}` : styles.folder}>
      <h2 className={styles.tab}>
        <TabIcon name="folder" />
        <span>{title}</span>
      </h2>
      <div className={styles.sheet}>{children}</div>
    </section>
  );
}
