import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { HomeText, SiteDetails } from '../../hooks/use-site.ts';
import { type FrontPart, useFrontNav } from './front-nav.ts';
import css from './front-page.module.css';
import { Photo, type PhotoName, SIZES } from './front-photos.tsx';
import { Detail, Filled } from './site-text.tsx';

const MENU: readonly (readonly [FrontPart, string])[] = [
  ['who', 'Who it is for'],
  ['dues', 'Dues'],
  ['visitors', 'Visitors'],
  ['map', 'The map'],
  ['officers', 'For officers'],
  ['join', 'How to join'],
];

export function Arrow({ isBack = false }: { readonly isBack?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d={isBack ? 'M19 12H5m6-6-6 6 6 6' : 'M5 12h14m-6-6 6 6-6 6'} />
    </svg>
  );
}

/** A small label above a heading, with a count beside it where there is one. */
export function Label({ children, count }: { readonly children: string; readonly count?: string }) {
  return (
    <div className={css.label}>
      <b>{children}</b>
      {count === undefined ? null : <span>{count}</span>}
    </div>
  );
}

/**
 * The name and the menu that float over the page, without a bar behind them.
 * The menu closes on a choice, on a press elsewhere and on Escape.
 */
export function FloatingHead({ details }: { readonly details: SiteDetails }) {
  const [isOpen, setIsOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const listId = useId();
  const nav = useFrontNav();

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const stop = new AbortController();
    document.addEventListener(
      'click',
      (event) => {
        if (event.target instanceof Node && wrap.current?.contains(event.target) !== true) {
          setIsOpen(false);
        }
      },
      { signal: stop.signal },
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          setIsOpen(false);
        }
      },
      { signal: stop.signal },
    );
    return () => {
      stop.abort();
    };
  }, [isOpen]);

  return (
    <>
      <div className={`${css.floating} ${css.brand}`}>
        <Detail details={details} name="name" />
        <i aria-hidden="true">.</i>
      </div>
      <div ref={wrap} className={`${css.floating} ${css.menuWrap}`}>
        <button
          type="button"
          className={css.menuButton}
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-label={isOpen ? 'Close the menu' : 'Menu'}
          onClick={() => {
            if (!isOpen && list.current !== null) {
              nav.reveal(list.current);
            }
            setIsOpen(!isOpen);
          }}
        >
          <span className={css.menuWord} aria-hidden="true">
            <span>Menu</span>
            <span>Close</span>
          </span>
          <i aria-hidden="true">
            <b />
            <b />
          </i>
        </button>
        <nav
          ref={list}
          id={listId}
          className={css.menuList}
          aria-label="On this page"
          hidden={!isOpen}
        >
          {MENU.map(([part, name], index) => (
            <button
              key={part}
              type="button"
              className={css.menuItem}
              onClick={() => {
                setIsOpen(false);
                nav.go(part);
              }}
            >
              <small>0{index + 1}</small>
              <span>{name}</span>
              <Arrow />
            </button>
          ))}
          <div className={css.menuFoot}>
            <span>Already a member?</span>
            <Link className={css.button} to="/sign-in">
              Sign in
            </Link>
          </div>
        </nav>
      </div>
    </>
  );
}

const SCATTERED: readonly PhotoName[] = ['path', 'park', 'vine', 'home', 'table', 'pool'];
const SLIDES: readonly PhotoName[] = ['street', 'palm', 'bloom', 'fam', 'white'];
const SCATTER_CLASSES = [
  css.scatter1,
  css.scatter2,
  css.scatter3,
  css.scatter4,
  css.scatter5,
  css.scatter6,
];

/** Each word on its own, so that the sentence can come in line by line. People who listen get it whole. */
function Statement({ text }: { readonly text: string }) {
  return (
    <p className={css.statement}>
      <span className={css.srOnly}>{text}</span>
      <span className={css.reelSlot} aria-hidden="true" data-word />
      {text.split(' ').map((word, index) => (
        // The words of one sentence keep their place.
        <Fragment key={index}>
          {' '}
          <span aria-hidden="true" data-word>
            {word}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

/** A heading whose words can rise one by one. People who listen get it whole. */
export function Words({ text }: { readonly text: string }) {
  return (
    <>
      <span className={css.srOnly}>{text}</span>
      {text.split(' ').map((word, index) => (
        <Fragment key={index}>
          <span className={css.wordClip} aria-hidden="true">
            <span className={css.wordInner}>{word}</span>
          </span>{' '}
        </Fragment>
      ))}
    </>
  );
}

/** The first screen, and what it turns into on the way down: scattered photos, a slide show, then one sentence. */
export function Hero({
  home,
  details,
  isCalm,
}: {
  readonly home: HomeText;
  readonly details: SiteDetails;
  readonly isCalm: boolean;
}) {
  const nav = useFrontNav();
  const top = (
    <section className={`${css.fullScreen} ${css.hero}`}>
      <Photo name="house" isFirst />
      <div className={css.shade} />
      <div className={`${css.shade} ${css.shadeDark}`} />
      <div className={css.mist} />
      <div className={css.mist} />
      <div className={css.heroText}>
        <h1>
          <Words text={home.title} />
        </h1>
        <div data-lead>
          <p>
            <Filled text={home.lead} details={details} />
          </p>
          <div className={css.heroActions}>
            <Link className={css.button} to="/sign-in">
              Sign in
            </Link>
            <button
              type="button"
              className={css.textLink}
              onClick={() => {
                nav.go('join');
              }}
            >
              How to join
            </button>
          </div>
        </div>
      </div>
      {isCalm ? null : (
        <>
          <div className={css.about}>
            <p className={css.quote}>{home.quote}</p>
            {SCATTERED.map((name, index) => (
              <Photo
                key={name}
                name={name}
                sizes={SIZES.small}
                className={`${css.scatter} ${SCATTER_CLASSES[index]}`}
              />
            ))}
            <div className={css.reel}>
              {SLIDES.map((name) => (
                <Photo key={name} name={name} isBare />
              ))}
            </div>
            <div className={css.reelArrows}>
              <button type="button" aria-label="Previous photo" data-reel="-1">
                <Arrow isBack />
              </button>
              <span className={css.reelCount} aria-hidden="true">
                01 / 0{SLIDES.length}
              </span>
              <button type="button" aria-label="Next photo" data-reel="1">
                <Arrow />
              </button>
            </div>
            <div className={css.statementBlock}>
              <Label>The app</Label>
              <Statement text={home.statement} />
              <i className={css.rule} />
              <p className={css.audience}>{home.audience}</p>
            </div>
          </div>
          <div className={css.veil} />
        </>
      )}
    </section>
  ); // On the plain page the sentence is a part of its own, under the first screen.
  return isCalm ? (
    <>
      {top}
      <div className={css.about}>
        <p className={css.statement}>{home.statement}</p>
        <p className={css.audience}>{home.audience}</p>
      </div>
    </>
  ) : (
    top
  );
}
