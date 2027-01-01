import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource-variable/archivo/standard.css';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SiteContent } from '../../hooks/use-site.ts';
import { useOpenApp } from '../../lib/opening.ts';
import { Ending, Footer, Officers } from './front-end.tsx';
import { Dues, Idea, Village, type VillageLook, Visitors } from './front-middle.tsx';
import type { FrontMotion } from './front-motion.ts';
import { type FrontNav, FrontNavContext, type FrontPart, JUMP } from './front-nav.ts';
import css from './front-page.module.css';
import { cls, loadVillageWhenNear, watchTone } from './front-still.ts';
import { FloatingHead, Hero } from './front-top.tsx';
import { STILL_MOMENT, type VillageView } from './village-flight.ts';

const LESS_MOTION = '(prefers-reduced-motion: reduce)';

function watchLessMotion(changed: () => void): () => void {
  const asked = window.matchMedia(LESS_MOTION);
  asked.addEventListener('change', changed);
  return () => {
    asked.removeEventListener('change', changed);
  };
}

/** Whether the reader asked their device for less motion. */
function useLessMotion(): boolean {
  return useSyncExternalStore(watchLessMotion, () => window.matchMedia(LESS_MOTION).matches);
}

/**
 * The home page that people see before they sign in (add-public-pages). Its
 * words come from the Product Owner. People who ask for less motion get each
 * part as a plain page, and the code that moves things is not loaded for them.
 */
export function FrontPage({ content }: { readonly content: SiteContent }) {
  const wantsLessMotion = useLessMotion();
  // The code that moves things did not arrive: the plain page says the same.
  const [hasNoMotion, setHasNoMotion] = useState(false);
  const isCalm = wantsLessMotion || hasNoMotion;
  useOpenApp();
  // Starting over is simpler than turning the motion off half way down the page.
  return (
    <Page
      key={String(isCalm)}
      content={content}
      isCalm={isCalm}
      // The setter itself, which stays the same between draws, so the page does not start over.
      onNoMotion={setHasNoMotion}
    />
  );
}

function Page({
  content,
  isCalm,
  onNoMotion,
}: {
  readonly content: SiteContent;
  readonly isCalm: boolean;
  readonly onNoMotion: (hasNone: true) => void;
}) {
  const { home, details } = content;
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<HTMLCanvasElement>(null);
  const motion = useRef<FrontMotion | null>(null);
  // A part that the menu was sent to before the motion code arrived.
  const wanted = useRef<FrontPart | null>(null);
  const [look, setLook] = useState<VillageLook>('scene');
  // One object for the whole life of the page: it reads the motion code when it is asked, so it works before that arrives.
  const [nav] = useState<FrontNav>(() => ({
    go(part) {
      const target = document.querySelector(`[data-part="${part}"]`);
      if (target !== null && motion.current !== null) {
        motion.current.go(target);
      } else {
        wanted.current = part;
        JUMP.go(part);
      }
    },
    toTop() {
      (motion.current ?? JUMP).toTop();
    },
    reveal(list) {
      motion.current?.reveal(list);
    },
  }));

  // The scroll effects and the 3D village are outside React: start them with the page, stop them when it goes (WEB-2).
  useEffect(() => {
    const page = root.current;
    const visitors = page?.querySelector(cls('visitors')) ?? null;
    if (page === null || page === undefined || visitors === null) {
      return undefined;
    }
    let view: VillageView | null = null;
    let isGone = false;
    const stopTone = watchTone(page);
    const stopVillage =
      canvas.current === null || film.current === null
        ? () => {}
        : loadVillageWhenNear(
            visitors,
            { scene: canvas.current, film: film.current },
            {
              isMoving: !isCalm,
              onView(made) {
                view = made;
                if (isCalm) {
                  made.show(STILL_MOMENT);
                } else {
                  motion.current?.showVillage();
                }
              },
              onFilm() {
                setLook('film');
              },
              onFlat() {
                setLook('flat');
              },
            },
          );
    const startMotion = async () => {
      try {
        const { startFrontMotion } = await import('./front-motion.ts');
        if (!isGone) {
          const started = startFrontMotion(page, () => view);
          motion.current = started;
          // The menu may have jumped to a part a moment ago. The motion code holds parts in
          // place, which makes the page longer above it: go there again once that is done.
          started.whenSet(() => {
            const target =
              wanted.current === null
                ? null
                : document.querySelector(`[data-part="${wanted.current}"]`);
            wanted.current = null;
            if (target !== null) {
              started.go(target);
            }
          });
        }
      } catch {
        if (!isGone) {
          onNoMotion(true);
        }
      }
    };
    if (!isCalm) {
      void startMotion();
    }
    return () => {
      isGone = true;
      stopVillage();
      stopTone();
      motion.current?.stop();
      motion.current = null;
      // The next page starts at its top, not where this one was left.
      window.scrollTo(0, 0);
    };
  }, [isCalm, onNoMotion]);

  return (
    <FrontNavContext value={nav}>
      <div ref={root} className={`${css.base} ${css.look} ${css.top} ${isCalm ? css.calm : ''}`}>
        <title>{details.name === '' ? 'HOA Hub' : details.name}</title>
        {isCalm ? null : <i className={css.progress} aria-hidden="true" />}
        <FloatingHead details={details} />
        <main>
          <Hero home={home} details={details} isCalm={isCalm} />
          <Idea home={home} details={details} />
          <Dues home={home} isCalm={isCalm} />
          <Visitors home={home} isCalm={isCalm} />
          <Village home={home} isCalm={isCalm} look={look} canvas={canvas} film={film} />
          <Officers home={home} isCalm={isCalm} />
          <Ending home={home} details={details} />
        </main>
        <Footer home={home} details={details} />
      </div>
    </FrontNavContext>
  );
}
