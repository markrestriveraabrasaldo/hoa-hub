import { type PointerEvent, type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Arrow } from './arrow.tsx';
import { Button } from './button.tsx';
import styles from './rows.module.css';

interface Light {
  readonly top: number;
  readonly height: number;
  /** It comes from another row. The first one is lit where it is. */
  readonly glides: boolean;
}

/** A list of rows divided by dotted rules. One light behind them follows the mouse to each row that opens something. */
export function Rows({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const [light, setLight] = useState<Light | null>(null);

  const follow = (event: PointerEvent<HTMLUListElement>) => {
    const { target, currentTarget, pointerType } = event;
    const row = [...currentTarget.children].find(
      (child) => target instanceof Node && child.contains(target),
    );
    if (!(row instanceof HTMLElement) || pointerType === 'touch') {
      return;
    }
    const { offsetTop: top, offsetHeight: height } = row;
    setLight((last) =>
      row.querySelector(`.${styles.link ?? ''}`) === null
        ? null
        : last?.top === top && last.height === height
          ? last
          : { top, height, glides: last !== null },
    );
  };

  return (
    <ul
      aria-label={label}
      className={[styles.rows, light && styles.lit, light?.glides && styles.glides]
        .filter(Boolean)
        .join(' ')}
      style={
        light === null
          ? undefined
          : {
              '--light-top': `${String(light.top)}px`,
              '--light-height': `${String(light.height)}px`,
            }
      }
      onPointerOver={follow}
      onPointerLeave={() => {
        setLight(null);
      }}
    >
      {children}
    </ul>
  );
}

interface RowProps {
  readonly title: string;
  /** A badge before the title. */
  readonly start?: ReactNode;
  /** An amount of money, joined to the title by dots. */
  readonly amount?: string;
  /** There is nothing to do about the amount, so it does not stand out. */
  readonly isQuiet?: boolean;
  readonly line?: string;
  /** More about the row, under the line. */
  readonly children?: ReactNode;
  /** A stamp, a button or a `RowLink`, at the end of the row. */
  readonly end?: ReactNode;
  /** What belongs to the row, across its whole width: a form, or rows inside it. */
  readonly below?: ReactNode;
  /** Shades the whole row, to show that `below` belongs to it. For a row in a `Sheet`. */
  readonly isOpen?: boolean;
  /** What the row is about is open somewhere else on the page. */
  readonly isPicked?: boolean;
}

export function Row({
  title,
  start,
  amount,
  isQuiet = false,
  line,
  children,
  end,
  below,
  isOpen = false,
  isPicked = false,
}: RowProps) {
  return (
    <li
      className={[styles.row, isOpen && styles.open, isPicked && styles.picked]
        .filter(Boolean)
        .join(' ')}
    >
      {start === undefined ? null : <div className={styles.start}>{start}</div>}
      <div className={styles.text}>
        <p className={amount === undefined ? styles.title : `${styles.title} ${styles.withAmount}`}>
          <span>{title}</span>
          {amount === undefined ? null : (
            <span className={isQuiet ? `${styles.amount} ${styles.quiet}` : styles.amount}>
              {amount}
            </span>
          )}
        </p>
        {line === undefined ? null : <p className={styles.line}>{line}</p>}
        {children}
      </div>
      {end === undefined ? null : <div className={styles.end}>{end}</div>}
      {below === undefined ? null : <div className={styles.below}>{below}</div>}
    </li>
  );
}

/** Opens what the row is about. Pressing anywhere on the row does it, so a row has one at most. */
export function RowLink({
  to,
  label,
  inNewTab = false,
  children,
}: {
  readonly to: string;
  /** What a screen reader says: every row has the same word on it. */
  readonly label: string;
  readonly inNewTab?: boolean;
  /** Left out where the arrow is enough, because the whole row is about one thing. */
  readonly children?: string;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={styles.link}
      {...(inNewTab ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      {children}
      <Arrow points="on" />
    </Link>
  );
}

/** Like `RowLink`, for what opens on the same page. */
export function RowButton({
  label,
  isOpen,
  onPress,
  children,
}: {
  readonly label: string;
  readonly isOpen: boolean;
  /** Gets the button, so that the keyboard can go back to it. */
  readonly onPress: (button: HTMLButtonElement) => void;
  /** A few words about the row, before the arrow. */
  readonly children?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={isOpen}
      className={`${styles.link} ${styles.button}`}
      onClick={({ currentTarget }) => {
        onPress(currentTarget);
      }}
    >
      {children === undefined ? null : <span className={styles.about}>{children}</span>}
      <Arrow points="on" />
    </button>
  );
}

/** A row that holds a form, such as the one being edited. */
export function FormRow({ children }: { readonly children: ReactNode }) {
  return <li className={styles.formRow}>{children}</li>;
}

/** A status in a word and a color, turned a little like a rubber stamp. */
export function Stamp({
  kind,
  children,
}: {
  readonly kind: 'waiting' | 'review' | 'problem' | 'good' | 'closed';
  readonly children: string;
}) {
  return <span className={`${styles.stamp} ${styles[kind]}`}>{children}</span>;
}

/** Labels and values with dots between them, like a receipt. */
export function Leaders({
  items,
}: {
  readonly items: readonly { readonly label: string; readonly value: ReactNode }[];
}) {
  return (
    <dl className={styles.leaders}>
      {items.map(({ label, value }) => (
        <div key={label} className={styles.leader}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface PagerProps {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}

/** Moves through a long list. Shows nothing when everything fits on one page. */
export function Pager({ page, pageSize, total, onPage }: PagerProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) {
    return null;
  }
  return (
    <div className={styles.pager}>
      <Button
        kind="secondary"
        isOff={page <= 1}
        onPress={() => {
          onPage(page - 1);
        }}
      >
        Previous
      </Button>
      <span>
        Page {page} of {pages}
      </span>
      <Button
        kind="secondary"
        isOff={page >= pages}
        onPress={() => {
          onPage(page + 1);
        }}
      >
        Next
      </Button>
    </div>
  );
}
