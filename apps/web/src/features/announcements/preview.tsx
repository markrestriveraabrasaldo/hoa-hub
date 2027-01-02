import { useState } from 'react';
import { PhotoScreen } from '../../components/photo-screen.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import type { Post } from './announcements-api.ts';
import { PostCard, PostLetter } from './post-parts.tsx';
import styles from './preview.module.css';

const LOOKS = [
  { value: 'list', label: 'On the list' },
  { value: 'opened', label: 'When opened' },
];

/** A post that was not sent yet, drawn by the same parts that draw it for a resident. */
export function Preview({
  post,
  photo,
  hoaName,
  onClose,
}: {
  readonly post: Post;
  /** Still on this device only. */
  readonly photo: File | undefined;
  readonly hoaName: string;
  readonly onClose: () => void;
}) {
  const [look, setLook] = useState('list');
  return (
    <PhotoScreen title="What residents will see" close="Close" onClose={onClose}>
      <div className={styles.page}>
        <div className={styles.column}>
          <RadioField
            legend="Show it"
            name="look"
            look="tabs"
            choices={LOOKS}
            picked={look}
            onPick={setLook}
          />
          {look === 'list' ? (
            <PostCard post={post} photo={photo} />
          ) : (
            <PostLetter post={post} photo={photo} hoaName={hoaName} />
          )}
          <p className={styles.hint}>Nothing is posted yet.</p>
        </div>
      </div>
    </PhotoScreen>
  );
}
