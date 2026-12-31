import { Fragment, type ReactNode } from 'react';
import type { SiteDetails } from '../../hooks/use-site.ts';
import css from './site-text.module.css';

/** What a text calls each detail, between `{` and `}`, and what the screen calls an empty one. */
export const DETAILS: readonly { key: keyof SiteDetails; word: string; label: string }[] = [
  { key: 'name', word: 'app name', label: 'App name' },
  { key: 'runBy', word: 'run by', label: 'Run by' },
  { key: 'supportEmail', word: 'support email', label: 'Support email' },
  { key: 'officer', word: 'data protection officer', label: 'Data protection officer' },
  { key: 'address', word: 'address', label: 'Address' },
];

/** One detail, or a yellow mark with its name while the owner has not filled it in. */
export function Detail({
  details,
  name,
}: {
  readonly details: SiteDetails;
  readonly name: keyof SiteDetails;
}) {
  const value = details[name].trim();
  if (value !== '') {
    return value;
  }
  return <mark className={css.blank}>{DETAILS.find(({ key }) => key === name)?.label}</mark>;
}

/**
 * A line of text with the details filled in where it says `{app name}` and
 * the like, and words between two `*` in italics. Everything else is shown as
 * it was typed, as text (WEB-10).
 */
export function Filled({
  text,
  details,
}: {
  readonly text: string;
  readonly details: SiteDetails;
}): ReactNode {
  return text.split(/(\{[^{}]+\}|\*[^*]+\*)/).map((piece, index) => {
    const key = `${String(index)}:${piece}`;
    if (piece.startsWith('*') && piece.endsWith('*') && piece.length > 2) {
      return <em key={key}>{piece.slice(1, -1)}</em>;
    }
    const detail = piece.startsWith('{')
      ? DETAILS.find(({ word }) => word === piece.slice(1, -1).trim().toLowerCase())
      : undefined;
    return detail === undefined ? (
      <Fragment key={key}>{piece}</Fragment>
    ) : (
      <Detail key={key} details={details} name={detail.key} />
    );
  });
}

type Block =
  | { readonly kind: 'text'; readonly line: string }
  | { readonly kind: 'dots'; readonly lines: readonly string[] }
  | { readonly kind: 'rows'; readonly rows: readonly (readonly [string, string])[] };

/** Groups the lines of a text: `- ` starts a dot, `= name: text` a row, anything else a paragraph. */
export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.split('\n').map((raw) => raw.trim())) {
    const last = blocks.at(-1);
    const colon = line.indexOf(':');
    if (line.startsWith('- ')) {
      if (last?.kind === 'dots') {
        blocks[blocks.length - 1] = { kind: 'dots', lines: [...last.lines, line.slice(2)] };
      } else {
        blocks.push({ kind: 'dots', lines: [line.slice(2)] });
      }
    } else if (line.startsWith('= ') && colon > 0) {
      const row = [line.slice(2, colon).trim(), line.slice(colon + 1).trim()] as const;
      if (last?.kind === 'rows') {
        blocks[blocks.length - 1] = { kind: 'rows', rows: [...last.rows, row] };
      } else {
        blocks.push({ kind: 'rows', rows: [row] });
      }
    } else if (line !== '') {
      blocks.push({ kind: 'text', line });
    }
  }
  return blocks;
}

/** A text of several lines as paragraphs, dots and rows (design Decision 4). */
export function Rich({ text, details }: { readonly text: string; readonly details: SiteDetails }) {
  return blocksOf(text).map((block, index) => {
    const key = String(index);
    if (block.kind === 'text') {
      return (
        <p key={key}>
          <Filled text={block.line} details={details} />
        </p>
      );
    }
    if (block.kind === 'dots') {
      return (
        <ul key={key} className={css.dots}>
          {block.lines.map((line) => (
            <li key={line}>
              <Filled text={line} details={details} />
            </li>
          ))}
        </ul>
      );
    }
    return (
      <dl key={key} className={css.rows}>
        {block.rows.map(([name, said]) => (
          <div key={name} className={css.row}>
            <dt>
              <Filled text={name} details={details} />
            </dt>
            <dd>
              <Filled text={said} details={details} />
            </dd>
          </div>
        ))}
      </dl>
    );
  });
}
