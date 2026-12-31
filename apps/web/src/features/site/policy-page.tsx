import '@fontsource/instrument-serif/400.css';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ButtonLink } from '../../components/button.tsx';
import { Problem, useProblem } from '../../components/problem.tsx';
import { StateMessage } from '../../components/state-message.tsx';
import { StatePage } from '../../components/state-page.tsx';
import { Waiting } from '../../components/waiting.tsx';
import { type SiteContent, siteQuery } from '../../hooks/use-site.ts';
import css from './policy-page.module.css';
import { Detail, Rich } from './site-text.tsx';

/** The two documents: what each is called, where it is, and which one the other is. */
const PAPERS = {
  privacy: { title: 'Privacy policy', other: 'terms', readOther: 'Read the terms' },
  terms: { title: 'Terms', other: 'privacy', readOther: 'Read the privacy policy' },
} as const;
export type Paper = keyof typeof PAPERS;

const LONG_DAY = new Intl.DateTimeFormat('en', { dateStyle: 'long' });
const two = (count: number) => String(count).padStart(2, '0');

/**
 * The privacy policy or the terms as everyone reads them (add-public-pages).
 * The Product Owner sees the same sheet for a draft, which has no date yet.
 */
export function PolicySheet({
  content,
  paper,
  policyAt,
}: {
  readonly content: SiteContent;
  readonly paper: Paper;
  /** The day from which it counts. A draft has none. */
  readonly policyAt: Date | null;
}) {
  const { details } = content;
  const { title, other, readOther } = PAPERS[paper];
  return (
    <div className={css.page}>
      <header className={css.head}>
        <div className={css.top}>
          <Link className={css.brand} to="/">
            <Detail details={details} name="name" />
            <i aria-hidden="true">.</i>
          </Link>
          <Link className={css.topLink} to="/sign-in">
            Sign in
          </Link>
        </div>
        <p className={css.label}>The small print</p>
        <h1>{title}</h1>
        <p className={css.date}>
          {policyAt === null ? 'Not live yet' : `In effect from ${LONG_DAY.format(policyAt)}`}
        </p>
      </header>
      <main className={css.parts}>
        {content[paper].map((part, index) => (
          <section key={part.title} className={css.part}>
            <span className={css.number} aria-hidden="true">
              {two(index + 1)}
            </span>
            <h2>{part.title}</h2>
            <div className={css.text}>
              <Rich text={part.text} details={details} />
            </div>
          </section>
        ))}
      </main>
      <footer className={css.foot}>
        <p>
          <Detail details={details} name="name" /> is run by{' '}
          <Detail details={details} name="runBy" />
        </p>
        <nav aria-label="More to read">
          <Link to={`/${other}`}>{readOther}</Link>
          <Link to="/">Home page</Link>
          {details.supportEmail === '' ? null : (
            <a href={`mailto:${details.supportEmail}`}>Contact</a>
          )}
        </nav>
      </footer>
    </div>
  );
}

/** `/privacy` and `/terms`, for everyone, signed in or not. */
function PolicyPage({ paper }: { readonly paper: Paper }) {
  const site = useQuery(siteQuery);
  const problem = useProblem(site);
  const { title } = PAPERS[paper];

  if (site.data !== undefined && site.data !== null) {
    return (
      <>
        <title>{`${title} · ${site.data.content.details.name}`}</title>
        <PolicySheet content={site.data.content} paper={paper} policyAt={site.data.policyAt} />
      </>
    );
  }
  if (site.data === null) {
    return (
      <StatePage title={title}>
        <StateMessage kind="waiting" title="Not ready yet" isPage>
          The {title.toLowerCase()} of this app {paper === 'terms' ? 'are' : 'is'} still being
          written. Please come back soon.
        </StateMessage>
        <ButtonLink to="/sign-in">Go to sign in</ButtonLink>
      </StatePage>
    );
  }
  return (
    <StatePage title={title}>
      {problem === null ? (
        <Waiting />
      ) : (
        <Problem
          isWhole
          isPage
          error={problem}
          busy={site.isFetching}
          onRetry={() => void site.refetch()}
        />
      )}
    </StatePage>
  );
}

export function PrivacyPage() {
  return <PolicyPage paper="privacy" />;
}

export function TermsPage() {
  return <PolicyPage paper="terms" />;
}
