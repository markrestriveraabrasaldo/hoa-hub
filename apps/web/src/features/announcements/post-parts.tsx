import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Arrow } from '../../components/arrow.tsx';
import { Button } from '../../components/button.tsx';
import { LocalPicture } from '../../components/local-picture.tsx';
import { CloseLook } from '../../components/close-look.tsx';
import { Leaf } from '../../components/leaf.tsx';
import { PhotoPrint } from '../../components/photo-print.tsx';
import { formatDay } from '../../lib/dates.ts';
import { fetchPhotoUrl, type Post } from './announcements-api.ts';
import styles from './announcements.module.css';
import looks from './places-field.module.css';
import { placesText, shortPlacesText } from './places.ts';

/** A link to the photo works for about a minute. After that a new one is asked for. */
const LINK_LASTS_MS = 45_000;

function PinWord() {
  return (
    <span className={styles.pinWord}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7" />
      </svg>
      Pinned
    </span>
  );
}

/** The small words above a title: what is new, pinned or Important, or who it is from. */
function Marks({ post, showsNew }: { readonly post: Post; readonly showsNew: boolean }) {
  const isNew = showsNew && post.isNew;
  return (
    <p className={styles.meta}>
      {isNew ? <span className={styles.newWord}>New</span> : null}
      {post.isPinned ? <PinWord /> : null}
      {post.isImportant ? <span className={styles.important}>Important</span> : null}
      {!isNew && !post.isPinned && !post.isImportant ? 'HOA office' : null}
    </p>
  );
}

/** Which phases and blocks a post is for, under its title. Nothing for a post that is not for some of them. */
export function ForWhom({
  post: { places },
  isShort = false,
}: {
  readonly post: Post;
  /** Only the first few places, for a card. */
  readonly isShort?: boolean;
}) {
  return places.length === 0 ? null : (
    <p className={looks.forWhom}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z" />
        <circle cx="12" cy="9.5" r="2.3" />
      </svg>
      <span>For {isShort ? shortPlacesText(places) : placesText(places)}</span>
    </p>
  );
}

/** Who sees a post, as the rows of a list for an admin. */
export function readerRows({ admin, places }: Post): { label: string; value: string }[] {
  if (admin?.audience === 'places') {
    return [
      { label: 'Who sees it', value: placesText(places) },
      { label: 'Guards', value: admin.guardsSee ? 'See it' : 'Do not see it' },
    ];
  }
  return [
    {
      label: 'Who sees it',
      value: admin?.audience === 'residents' ? 'Residents only' : 'Everyone',
    },
  ];
}

/** The same for a card. The line under its title already says which phases and blocks. */
export function ReaderChip({ admin }: Pick<Post, 'admin'>) {
  if (admin === undefined || (admin.audience === 'places' && !admin.guardsSee)) {
    return null;
  }
  const words = { everyone: 'Everyone', residents: 'Residents only', places: 'Guards too' };
  return <span className={styles.chip}>{words[admin.audience]}</span>;
}

/**
 * The photo of a post. It needs a link first, which only someone who may see
 * the post gets. When it does not load, the rest of the post stays, with a way
 * to try again (add-announcements, "Photo does not load for a reader").
 */
export function PostPhoto({
  id,
  isOpened = true,
}: {
  readonly id: number;
  /** Not on a card of the list, which is one link as a whole. The opened post has the button. */
  readonly isOpened?: boolean;
}) {
  const link = useQuery({
    queryKey: ['announcements', 'photo', id],
    queryFn: ({ signal }) => fetchPhotoUrl(id, signal),
    staleTime: LINK_LASTS_MS,
    retry: false,
  });
  // The link that did not load. A new link gets a new try.
  const [failed, setFailed] = useState<string>();
  if (link.isError || (link.data !== undefined && failed === link.data)) {
    return (
      <div className={styles.photoBox}>
        <div className={styles.noPhoto}>
          <p>The photo did not load.</p>
          {isOpened ? (
            <Button
              kind="secondary"
              busy={link.isFetching}
              onPress={() => {
                setFailed(undefined);
                void link.refetch();
              }}
            >
              Try the photo again
            </Button>
          ) : null}
        </div>
      </div>
    );
  }
  const picture = (
    <img
      src={link.data}
      alt="Attached to this announcement"
      className={styles.photo}
      onError={() => {
        setFailed(link.data);
      }}
    />
  );
  return (
    <div className={styles.photoBox}>
      {link.data === undefined ? null : isOpened ? (
        <PhotoPrint
          look="flat"
          title="Photo"
          picture={picture}
          large={
            <CloseLook
              url={link.data}
              alt="Attached to this announcement, large"
              onExpired={() => void link.refetch()}
            />
          }
        />
      ) : (
        picture
      )}
    </div>
  );
}

/** The photo of a post that was not sent yet. */
function LocalPhoto({ file }: { readonly file: File }) {
  return (
    <div className={styles.photoBox}>
      <LocalPicture file={file} alt="Attached to this announcement" className={styles.photo} />
    </div>
  );
}

/** A card is one link as a whole. Before the post is sent there is no page to open. */
function Whole({
  to,
  className,
  children,
}: {
  readonly to: string | undefined;
  readonly className: string;
  readonly children: ReactNode;
}) {
  return to === undefined ? (
    <div className={className}>{children}</div>
  ) : (
    <Link to={to} className={className}>
      {children}
    </Link>
  );
}

/** One post on the notice board: its own sheet, with the day as a calendar leaf (Look A). */
export function PostCard({
  post,
  to,
  photo,
}: {
  readonly post: Post;
  readonly to?: string;
  /** In place of the saved one, for a post that was not sent yet. */
  readonly photo?: File | undefined;
}) {
  const className = [styles.post, post.isPinned && styles.pinned, post.isNew && styles.isNew]
    .filter(Boolean)
    .join(' ');
  return (
    <Whole to={to} className={className}>
      {post.isPinned ? <span className={styles.pin} /> : null}
      <div className={styles.head}>
        <Leaf day={post.postedOn} />
        <div className={styles.words}>
          <Marks post={post} showsNew />
          <h2 className={styles.title}>{post.title}</h2>
          <ForWhom post={post} isShort />
        </div>
      </div>
      <p className={styles.text}>{post.text}</p>
      {photo === undefined ? null : <LocalPhoto file={photo} />}
      {post.hasPhoto ? <PostPhoto id={post.id} isOpened={false} /> : null}
      <div className={styles.foot}>
        <span>
          {post.editedOn === null
            ? `Posted ${formatDay(post.postedOn)}`
            : `Edited ${formatDay(post.editedOn)}`}
        </span>
        <b>
          Read <Arrow points="on" />
        </b>
      </div>
    </Whole>
  );
}

/**
 * An opened post, as a letter from the HOA office. The text is drawn as plain
 * text: a web address in it cannot be pressed, and code in it does not run.
 */
export function PostLetter({
  post,
  hoaName,
  photo,
}: {
  readonly post: Post;
  readonly hoaName: string;
  /** In place of the saved one, for a post that was not sent yet. */
  readonly photo?: File | undefined;
}) {
  const signed = [
    `${hoaName} HOA office`,
    `posted ${formatDay(post.postedOn)}`,
    ...(post.editedOn === null ? [] : [`Edited ${formatDay(post.editedOn)}`]),
    ...(post.endsOn === null ? [] : [`shown until ${formatDay(post.endsOn)}`]),
  ];
  return (
    <article className={styles.letter}>
      <div className={styles.head}>
        <Leaf day={post.postedOn} />
        <div className={styles.words}>
          <Marks post={post} showsNew={false} />
          <h2>{post.title}</h2>
          <ForWhom post={post} />
        </div>
      </div>
      <div className={styles.body}>
        <p>{post.text}</p>
      </div>
      {photo === undefined ? null : <LocalPhoto file={photo} />}
      {post.hasPhoto ? <PostPhoto id={post.id} /> : null}
      <p className={styles.sign}>{signed.join(' · ')}</p>
    </article>
  );
}

/** What a list says while the HOA has posted nothing. */
export function NoPosts({
  action,
  children,
}: {
  readonly action?: ReactNode;
  readonly children: string;
}) {
  return (
    <div className={styles.empty}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M4 10v4h3l8 4V6l-8 4z" />
        <path d="M18 9.5a3.6 3.6 0 0 1 0 5M7.5 14v5h2.8v-3.6" />
      </svg>
      <h2>No announcements yet</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}
