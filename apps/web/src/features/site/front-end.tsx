import { Link } from 'react-router';
import type { HomeText, SiteDetails } from '../../hooks/use-site.ts';
import { type FrontPart, useFrontNav } from './front-nav.ts';
import css from './front-page.module.css';
import { Photo, type PhotoName, SIZES } from './front-photos.tsx';
import { Label, Words } from './front-top.tsx';
import { Detail, Filled, Rich } from './site-text.tsx';

const OFFICER_LABELS = ['People', 'Dues', 'Gates'];
const OFFICER_PHOTOS: readonly PhotoName[] = ['lawn', 'vine', 'white'];

const tagsOf = (tags: string): string[] =>
  tags
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '');

/**
 * What officers of an HOA get: a small photo that grows to fill the screen,
 * then becomes a tall card with its text beside it and the next photo waiting.
 */
export function Officers({ home, isCalm }: { readonly home: HomeText; readonly isCalm: boolean }) {
  const count = String(home.officers.length).padStart(2, '0');
  if (isCalm) {
    return (
      <>
        <section className={css.officersStill} data-part="officers">
          <Label>For HOA officers</Label>
          <h2>{home.officersTitle}</h2>
        </section>
        <section className={css.officerSlides}>
          <div className={css.officerTrack}>
            {home.officers.map(({ title, text, tags }, index) => (
              <div key={title} className={css.officerSlide}>
                <Photo name={OFFICER_PHOTOS[index] ?? 'lawn'} />
                <div>
                  <Label>{OFFICER_LABELS[index] ?? ''}</Label>
                  <h2>{title}</h2>
                  <p>{text}</p>
                  <p className={css.officerTags}>{tagsOf(tags).join(' · ')}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </>
    );
  }
  return (
    // The slides stand on the light page of this part.
    <section className={`${css.officersIntro} ${css.light}`} data-part="officers">
      <div className={css.centerHead}>
        <Label>For HOA officers</Label>
        <h2>{home.officersTitle}</h2>
      </div>
      <div className={`${css.fullScreen} ${css.officers}`}>
        {OFFICER_PHOTOS.map((name, index) => (
          <Photo
            key={name}
            name={name}
            sizes={index === 0 ? SIZES.whole : SIZES.half}
            // The first photo fills the screen for a while, with a shade under the name and the menu.
            className={index === 0 ? `${css.frame} ${css.officerPhoto0}` : css.frame}
          />
        ))}
        <h3 className={css.officerOver}>{home.officersLine}</h3>
        {home.officers.map(({ title, text, tags }, index) => (
          <div key={title} className={css.officerText}>
            <Label>{OFFICER_LABELS[index] ?? ''}</Label>
            <h2>{title}</h2>
            <p>{text}</p>
            <ul className={css.officerTagList}>
              {tagsOf(tags).map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          </div>
        ))}
        <div className={css.officerCount} aria-hidden="true">
          <b>For HOA officers</b>
          <span className={css.officerNumber}>01</span>
          <span>/ {count}</span>
        </div>
        <div className={`${css.veil} ${css.veilDark}`} />
      </div>
    </section>
  );
}

/** How to join, and why the app asks for details. */
export function Ending({
  home,
  details,
}: {
  readonly home: HomeText;
  readonly details: SiteDetails;
}) {
  return (
    <>
      <section className={`${css.fullScreen} ${css.ending}`} data-part="join">
        <Photo name="pool" />
        <div className={css.shade} />
        <div className={css.inner}>
          <h2>
            <Words text={home.joinTitle} />
          </h2>
          <div>
            <ol className={css.joinSteps}>
              {home.joinSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className={css.notYet}>
              <Filled text={home.notYet} details={details} />
            </p>
          </div>
        </div>
      </section>
      <section className={css.why}>
        <h2>{home.whyTitle}</h2>
        <div>
          <Rich text={home.why} details={details} />
        </div>
      </section>
    </>
  );
}

const FOOT_PARTS: readonly (readonly [FrontPart, string])[] = [
  ['dues', 'Dues and the office'],
  ['visitors', 'Visitors'],
  ['map', 'The map'],
  ['officers', 'For HOA officers'],
];

/** The foot of the page, in a rounded frame: the big line, the ways around the page, and the small print. */
export function Footer({
  home,
  details,
}: {
  readonly home: HomeText;
  readonly details: SiteDetails;
}) {
  const nav = useFrontNav();
  // The big line breaks after its first comma, as in “Your village, in one app”.
  const [first, ...rest] = home.title.split(', ');
  return (
    <footer className={css.footer}>
      <div className={css.footerPanel}>
        <div className={css.footerRow}>
          <span>
            <Detail details={details} name="name" />
          </span>
          <span>{home.title}</span>
        </div>
        <div className={css.footerMiddle}>
          <div>
            <div className={css.wordmark}>
              {first}
              {rest.length === 0 ? null : (
                <>
                  ,<br />
                  {rest.join(', ')}
                </>
              )}
            </div>
            <p>{home.footLine}</p>
          </div>
          <div className={css.footerColumns}>
            <div>
              <b>On this page</b>
              {FOOT_PARTS.map(([part, name]) => (
                <button
                  key={part}
                  type="button"
                  onClick={() => {
                    nav.go(part);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
            <div>
              <b>The small print</b>
              <Link to="/privacy">Privacy policy</Link>
              <Link to="/terms">Terms</Link>
              {details.supportEmail === '' ? null : (
                <a href={`mailto:${details.supportEmail}`}>Contact</a>
              )}
            </div>
          </div>
        </div>
        <div className={css.footerRow}>
          <span>
            <Detail details={details} name="name" /> is run by{' '}
            <Detail details={details} name="runBy" />
          </span>
          <button
            type="button"
            onClick={() => {
              nav.toTop();
            }}
          >
            Back to top
          </button>
        </div>
      </div>
    </footer>
  );
}
