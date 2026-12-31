import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router';
import { Loaded } from '../../components/loaded.tsx';
import { StatePage } from '../../components/state-page.tsx';
import type { SiteContent } from '../../hooks/use-site.ts';
import styles from './app-pages.module.css';
import { FrontPage } from './front-page.tsx';
import { PolicySheet } from './policy-page.tsx';
import { draftQuery, versionQuery } from './site-api.ts';

const PAGES = [
  ['home', 'Home page'],
  ['privacy', 'Privacy policy'],
  ['terms', 'Terms'],
] as const;
type Shown = (typeof PAGES)[number][0];

const DAY = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/**
 * A draft, or a version that was live, as a page (app-and-pages spec, "How it
 * will look"). Only a Product Owner gets an answer from the backend here.
 */
export function SeePagesPage() {
  const { version = '', page = '' } = useParams();
  const shown = PAGES.find(([name]) => name === page)?.[0];
  if (shown === undefined || (version !== 'draft' && !/^\d+$/.test(version))) {
    return <Navigate to="/app-pages" replace />;
  }
  return version === 'draft' ? (
    <SeeDraft shown={shown} />
  ) : (
    <SeeVersion id={Number(version)} shown={shown} />
  );
}

function SeeDraft({ shown }: { readonly shown: Shown }) {
  const draft = useQuery(draftQuery);
  if (draft.data === undefined) {
    return (
      <StatePage title="Your draft">
        <Loaded query={draft}>{() => null}</Loaded>
      </StatePage>
    );
  }
  return (
    <Seen content={draft.data.content} policyAt={null} shown={shown} name="Your draft" at="draft" />
  );
}

function SeeVersion({ id, shown }: { readonly id: number; readonly shown: Shown }) {
  const version = useQuery(versionQuery(id));
  if (version.data === undefined) {
    return (
      <StatePage title="An earlier version">
        <Loaded query={version}>{() => null}</Loaded>
      </StatePage>
    );
  }
  return (
    <Seen
      content={version.data.content}
      policyAt={version.data.policyAt}
      shown={shown}
      name={`In effect from ${DAY.format(version.data.policyAt)}`}
      at={String(id)}
    />
  );
}

function Seen({
  content,
  policyAt,
  shown,
  name,
  at,
}: {
  readonly content: SiteContent;
  readonly policyAt: Date | null;
  readonly shown: Shown;
  /** Which version this is, in words. */
  readonly name: string;
  /** Which version this is, in the address. */
  readonly at: string;
}) {
  return (
    <>
      {shown === 'home' ? (
        <FrontPage content={content} />
      ) : (
        <PolicySheet content={content} paper={shown} policyAt={policyAt} />
      )}
      <nav className={styles.seeBar} aria-label="This preview">
        <Link to={at === 'draft' ? '/app-pages' : '/app-pages/versions'}>Back to editing</Link>
        <span className={styles.seeName}>{name}</span>
        {PAGES.map(([page, label]) => (
          <Link
            key={page}
            to={`/app-pages/see/${at}/${page}`}
            aria-current={page === shown ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
