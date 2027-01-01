import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import css from './front-page.module.css';
import { cls } from './front-still.ts';
import { FLIGHT_END, momentAt, type VillageView } from './village-flight.ts';

/**
 * The motion of the home page (add-public-pages, Decision 9): parts that stay
 * in place while the reader scrolls through what happens in them. It was
 * approved as a sample page and moved here part by part, so the numbers are
 * the ones that were looked at: a time on a timeline, a share of the window.
 * Change one and look at the page.
 *
 * Nothing here runs for people who ask for less motion: they get the still
 * layout, and this file is not loaded.
 */
export interface FrontMotion {
  /** Scrolls to a part of the page. */
  go(target: Element): void;
  /**
   * Runs once the parts that are held in place have taken their room. They make the
   * page longer, so before that a part is not yet where it stays.
   */
  whenSet(run: () => void): void;
  toTop(): void;
  /** Opens the list of the menu from its top edge. */
  reveal(list: HTMLElement): void;
  /** The 3D village has arrived: put it where the scroll is. */
  showVillage(): void;
  stop(): void;
}

/** How long the page takes to a part that was picked in the menu. */
const MENU_SECONDS = 1.7;
/** Below the floating name, where a part that is held in place starts. */
const TOP = 64;
const FULL = 'inset(0% 0% 0% 0%)';
const width = () => window.innerWidth;
const height = () => window.innerHeight;

type Box = readonly [x: number, y: number, width: number, height: number];
type Frame = readonly [left: number, top: number, width: number, height: number, radius: number];

function need<T>(found: T | null | undefined, what: string): T {
  if (found === null || found === undefined) {
    throw new Error(`The home page has no ${what}.`);
  }
  return found;
}

/** What each part needs: where it is, how wide the window is, and how to scroll somewhere. */
interface Stage {
  readonly root: HTMLElement;
  readonly isWide: boolean;
  /** Listeners that end with the motion. */
  readonly signal: AbortSignal;
  readonly one: (selector: string, within?: Element) => HTMLElement;
  readonly all: (selector: string, within?: Element) => HTMLElement[];
  readonly jump: (y: number) => void;
  /** What moves the page: a finger on it, the glide after a finger, or anything else. */
  readonly movedBy: () => MovedBy;
}

type MovedBy = 'finger' | 'glide' | 'other';

const nothing = () => {};
const refresh = () => {
  ScrollTrigger.refresh();
};

/** A box as GSAP wants it. The numbers are asked for again when the window changes. */
const boxAt = (of: () => Box, radius: number): gsap.TweenVars => ({
  x: () => of()[0],
  y: () => of()[1],
  width: () => of()[2],
  height: () => of()[3],
  borderRadius: radius,
});

const frameAt = ([left, top, wide, tall, radius]: Frame, alpha = 1): gsap.TweenVars => ({
  left,
  top,
  width: wide,
  height: tall,
  borderRadius: radius,
  autoAlpha: alpha,
});

/** A frame on the way from one to another. */
const between = (from: Frame, to: Frame, part: number): Frame => [
  from[0] + (to[0] - from[0]) * part,
  from[1] + (to[1] - from[1]) * part,
  from[2] + (to[2] - from[2]) * part,
  from[3] + (to[3] - from[3]) * part,
  from[4] + (to[4] - from[4]) * part,
];
const smooth = (part: number) => part * part * (3 - 2 * part);
const share = (value: number) => Math.max(0, Math.min(1, value));

export function startFrontMotion(
  root: HTMLElement,
  getVillage: () => VillageView | null,
): FrontMotion {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  const lenis = new Lenis({ lerp: 0.11, anchors: false });
  lenis.on('scroll', () => {
    ScrollTrigger.update();
  });
  const step = (time: number) => {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(step);
  gsap.ticker.lagSmoothing(0);

  const stopListening = new AbortController();
  const listen = { passive: true, signal: stopListening.signal };
  let movedBy: MovedBy = 'other';
  const scrollItself = (to: number, duration: number) => {
    movedBy = 'other';
    lenis.scrollTo(to, { duration, force: true });
  };
  window.addEventListener(
    'touchstart',
    () => {
      // A finger on the screen takes the page over at once. Lenis waits until the finger moves,
      // and the page would go on by itself under it.
      if (lenis.isScrolling === 'smooth') {
        lenis.stop();
        lenis.start();
      }
      movedBy = 'finger';
    },
    listen,
  );
  const letGo = () => {
    movedBy = 'glide';
  };
  window.addEventListener('touchend', letGo, listen);
  window.addEventListener('touchcancel', letGo, listen);
  const useOther = () => {
    movedBy = 'other';
  };
  window.addEventListener('wheel', useOther, listen);
  window.addEventListener('keydown', useOther, listen);
  let showVillage = nothing;
  const media = gsap.matchMedia();
  // The first of the two is always true, so the page is built once, and again when it crosses 760px (UI-9).
  media.add(
    { always: '(min-width: 0px)', wide: '(min-width: 760px)' },
    (context) => {
      const ends = new AbortController();
      const stage: Stage = {
        root,
        isWide: context.conditions?.['wide'] === true,
        signal: ends.signal,
        one: (selector, within = root) =>
          need(within.querySelector<HTMLElement>(selector), selector),
        all: (selector, within = root) => [...within.querySelectorAll<HTMLElement>(selector)],
        jump: (y) => {
          scrollItself(y, 1.3);
        },
        movedBy: () => movedBy,
      };
      const undoHero = moveHero(stage);
      moveLightParts(stage);
      moveDues(stage);
      moveVisitors(stage);
      showVillage = moveVillage(stage, getVillage);
      const undoOfficers = moveOfficers(stage);
      moveEnding(stage);
      return () => {
        ends.abort();
        undoHero();
        undoOfficers();
      };
    },
    root,
  );

  window.addEventListener('load', refresh, { signal: stopListening.signal });
  const refreshWithFonts = async () => {
    await document.fonts.ready;
    if (!stopListening.signal.aborted) {
      refresh();
    }
  };
  void refreshWithFonts();

  return {
    go(target) {
      const held = target.closest('.pin-spacer') ?? target;
      // Lenis measures the page a moment after it changed. Until then it would stop at the old end.
      lenis.resize();
      scrollItself(held.getBoundingClientRect().top + window.scrollY + 2, MENU_SECONDS);
    },
    whenSet(run) {
      const once = () => {
        ScrollTrigger.removeEventListener('refresh', once);
        run();
      };
      ScrollTrigger.addEventListener('refresh', once);
      stopListening.signal.addEventListener('abort', () => {
        ScrollTrigger.removeEventListener('refresh', once);
      });
    },
    toTop() {
      scrollItself(0, MENU_SECONDS);
    },
    reveal(list) {
      gsap.fromTo(
        list,
        { clipPath: 'inset(0% 0% 100% 0% round 22px)', y: -10 },
        {
          clipPath: 'inset(0% 0% 0% 0% round 22px)',
          y: 0,
          duration: 0.55,
          ease: 'power3.out',
          overwrite: true,
          clearProps: 'clipPath',
        },
      );
      gsap.fromTo(
        list.children,
        { y: 18, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.45,
          stagger: 0.045,
          delay: 0.08,
          ease: 'power3.out',
          overwrite: true,
        },
      );
    },
    showVillage: () => {
      showVillage();
    },
    stop() {
      stopListening.abort();
      media.revert();
      gsap.ticker.remove(step);
      lenis.destroy();
    },
  };
}

/** Each child of a block comes up as the block comes into view. */
function rise(block: Element, at = 'top 72%'): void {
  gsap.from(block.children, {
    y: 70,
    autoAlpha: 0,
    duration: 1.2,
    stagger: 0.14,
    ease: 'power3.out',
    scrollTrigger: { trigger: block, start: at },
  });
}

/** The words of a heading rise out of their frames. */
function riseWords(
  heading: Element,
  trigger: string | Element,
  at: string,
  more: gsap.TweenVars = {},
) {
  gsap.from(heading.querySelectorAll(cls('wordInner')), {
    yPercent: 115,
    duration: 1,
    stagger: 0.05,
    ease: 'power4.out',
    scrollTrigger: { trigger, start: at },
    ...more,
  });
}

/**
 * The first screen. Going down, the photo darkens, small photos come up at
 * angles, one of them grows into a slide show, then shrinks into the start of
 * one sentence that appears line by line.
 */
function moveHero({ root, isWide, signal, one, all }: Stage): () => void {
  gsap.to(cls('progress'), {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { start: 0, end: 'max', scrub: 0.3 },
  });
  const hero = one(cls('hero'));
  gsap.from(all(`h1 ${cls('wordInner')}`, hero), {
    yPercent: 115,
    duration: 1.2,
    stagger: 0.09,
    ease: 'power4.out',
    delay: 0.15,
  });
  gsap.from(all(`:scope > ${cls('photo')} img`, hero), {
    scale: 1.2,
    duration: 2.6,
    ease: 'power3.out',
  });
  gsap.from('[data-lead]', { y: 30, autoAlpha: 0, duration: 1, delay: 0.8 });

  hero.classList.add(css.live ?? 'live');
  const about = one(cls('about'), hero);
  const [mist1 = null, mist2 = null] = all(cls('mist'), hero);
  const reel = one(cls('reel'), hero);
  const slides = all('img', reel);
  const scattered = all(cls('scatter'), hero).filter(
    (photo) => getComputedStyle(photo).display !== 'none',
  );
  const sentence = one(`${cls('statementBlock')} ${cls('statement')}`, hero);
  const slot = one(cls('reelSlot'), sentence);
  const lineClass = css.line ?? 'line';
  const innerClass = css.lineInner ?? 'lineInner';

  /** Takes the words out of the lines they were put in. */
  const unsplit = () => {
    for (const line of all(`.${lineClass}`, sentence)) {
      line.replaceWith(...(line.firstElementChild?.childNodes ?? []));
    }
  };
  /** Puts the words of each line of the sentence, as it wraps now, in a frame of their own. */
  const split = () => {
    unsplit();
    const words = all('[data-word]', sentence);
    const rows: HTMLElement[][] = [[slot]];
    let top = words[1]?.offsetTop ?? 0;
    for (const word of words.slice(1)) {
      if (Math.abs(word.offsetTop - top) > 12) {
        rows.push([]);
        top = word.offsetTop;
      }
      rows.at(-1)?.push(word);
    }
    for (const row of rows) {
      const line = document.createElement('span');
      const inner = document.createElement('span');
      line.className = lineClass;
      inner.className = innerClass;
      row[0]?.before(line);
      line.append(inner);
      row.forEach((word, index) => {
        if (index > 0) {
          inner.append(' ');
        }
        inner.append(word);
      });
    }
  };
  const shown = { part: 0 };
  /** Each line comes up a little after the one above it. */
  const paint = () => {
    const lines = all(`.${innerClass}`, sentence);
    const count = lines.length + 1.5;
    lines.forEach((line, index) => {
      const risen = share(((shown.part - index / count) * count) / 2.5);
      gsap.set(line, { yPercent: 108 * (1 - risen) * (1 - risen) });
    });
  };
  const again = () => {
    split();
    paint();
  };
  again();
  ScrollTrigger.addEventListener('refreshInit', again);

  const small = (): Box =>
    isWide
      ? [width() * 0.27, height() * 0.27, width() * 0.46, height() * 0.42]
      : [width() * 0.1, height() * 0.34, width() * 0.8, height() * 0.28];
  /** Where the slide show ends up: the empty place at the start of the sentence. */
  const inSentence = (): Box => {
    const outer = about.getBoundingClientRect();
    const place = slot.getBoundingClientRect();
    const line = slot.parentElement;
    const lifted =
      line === null || line.parentElement === null
        ? 0
        : line.getBoundingClientRect().top - line.parentElement.getBoundingClientRect().top;
    return [place.left - outer.left, place.top - lifted - outer.top, place.width, place.height];
  };
  gsap.set(reel, boxAt(small, 14));
  gsap.set(slides.slice(1), { xPercent: 100 });
  gsap.set(cls('rule'), { scaleX: 0 });
  gsap.set(
    `${cls('statementBlock')} ${cls('label')}, ${cls('statementBlock')} ${cls('audience')}`,
    {
      autoAlpha: 0,
    },
  );
  gsap.set(cls('reelArrows'), { autoAlpha: 0 });

  const timeline = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: hero,
      start: 'top top',
      end: '+=690%',
      pin: true,
      scrub: 0.5,
      invalidateOnRefresh: true,
    },
  });

  // The slide show: the arrows, and by itself while it fills the screen.
  let current = 0;
  let wait: gsap.core.Tween | null = null;
  const counter = root.querySelector(cls('reelCount'));
  const show = (by: number) => {
    const from = slides[current];
    current = (current + by + slides.length) % slides.length;
    const to = slides[current];
    if (from === undefined || to === undefined) {
      return;
    }
    for (const slide of slides) {
      gsap.killTweensOf(slide);
      if (slide !== from && slide !== to) {
        gsap.set(slide, { xPercent: 100 });
      }
    }
    gsap.fromTo(to, { xPercent: 100 * by }, { xPercent: 0, duration: 0.9, ease: 'power2.inOut' });
    gsap.to(from, { xPercent: -100 * by, duration: 0.9, ease: 'power2.inOut' });
    if (counter !== null) {
      counter.textContent = `0${String(current + 1)} / 0${String(slides.length)}`;
    }
    wait?.kill();
    wait = gsap.delayedCall(3.4, next);
  };
  const next = () => {
    const time = timeline.time();
    if (time > 1.5 && time < 6.5 && !document.hidden) {
      show(1);
    } else {
      wait = gsap.delayedCall(1.2, next);
    }
  };
  wait = gsap.delayedCall(2.6, next);
  for (const button of all(`${cls('reelArrows')} button`, hero)) {
    button.addEventListener(
      'click',
      () => {
        show(Number(button.dataset['reel']));
      },
      { signal },
    );
  }

  timeline
    .fromTo(all(`:scope > ${cls('photo')}`, hero), { scale: 1 }, { scale: 1.22, duration: 2.4 }, 0)
    .to(cls('heroText'), { yPercent: -45, autoAlpha: 0, duration: 0.8 }, 0.05)
    .to(cls('shadeDark'), { opacity: 1, duration: 1.5 }, 0.5)
    .fromTo(
      mist1,
      { yPercent: 0, xPercent: -8 },
      { yPercent: -165, xPercent: 4, duration: 2 },
      0.15,
    )
    .fromTo(
      mist2,
      { yPercent: 0, xPercent: 12, scale: 1.2 },
      { yPercent: -110, xPercent: -6, scale: 1.2, duration: 1.8 },
      0.4,
    )
    .fromTo(about, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 1.5)
    .fromTo(cls('quote'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.4 }, 1.6)
    .from(
      scattered,
      { y: () => height() * 0.75, autoAlpha: 0, duration: 0.9, stagger: 0.07, ease: 'power2.out' },
      1.6,
    )
    .fromTo(
      reel,
      { autoAlpha: 0, yPercent: 120 },
      { autoAlpha: 1, yPercent: 0, duration: 0.9, ease: 'power2.out' },
      1.6,
    )
    .to(scattered, { autoAlpha: 0, scale: 0.9, duration: 0.6 }, 2.9)
    .to(cls('quote'), { autoAlpha: 0, duration: 0.4 }, 2.9)
    .to(
      reel,
      {
        ...boxAt(() => [12, 12, width() - 24, height() - 24], 18),
        duration: 1,
        ease: 'power1.inOut',
      },
      2.9,
    )
    // A shade at the top of the photo, so that the name and the menu stay readable over it.
    .fromTo(reel, { '--sc': 0 }, { '--sc': 1, duration: 0.5 }, 3.3)
    .to(reel, { '--sc': 0, duration: 0.4 }, 5.2)
    .to(cls('reelArrows'), { autoAlpha: 1, duration: 0.3 }, 3.6)
    .to(cls('reelArrows'), { autoAlpha: 0, duration: 0.25 }, 5.1)
    .to(reel, { ...boxAt(inSentence, 5), duration: 1.1, ease: 'power2.inOut' }, 5.3)
    .to(`${cls('statementBlock')} ${cls('label')}`, { autoAlpha: 1, duration: 0.3 }, 5.7)
    .to(shown, { part: 1, duration: 1.4, onUpdate: paint }, 5.7)
    .to(cls('rule'), { scaleX: 1, duration: 0.6 }, 6.8)
    .to(`${cls('statementBlock')} ${cls('audience')}`, { autoAlpha: 1, duration: 0.4 }, 7.2)
    .to(one(cls('veil'), hero), { yPercent: -97, duration: 1.7, ease: 'power1.inOut' }, 8.2)
    .to({}, { duration: 0.25 });

  return () => {
    ScrollTrigger.removeEventListener('refreshInit', again);
    wait?.kill();
    unsplit();
    hero.classList.remove(css.live ?? 'live');
  };
}

/** The light pages: headings rise word by word, rows come up one after another. */
function moveLightParts({ one, all }: Stage): void {
  rise(one(`${cls('idea')} ${cls('centerHead')}`), 'top 97%');
  riseWords(one(`${cls('whoHead')} h2`), cls('who'), 'top 70%');
  gsap.from(all(cls('whoRow')), {
    y: 50,
    autoAlpha: 0,
    duration: 0.9,
    stagger: 0.14,
    ease: 'power3.out',
    scrollTrigger: { trigger: '[data-rows]', start: 'top 78%' },
  });
  riseWords(one(`${cls('trustHead')} h2`), cls('trustHead'), 'top 75%');
  gsap.from(all(cls('trustItem')), {
    y: 60,
    autoAlpha: 0,
    duration: 0.9,
    stagger: 0.1,
    ease: 'power3.out',
    scrollTrigger: { trigger: cls('trustGrid'), start: 'top 80%' },
  });
  rise(one(`${cls('officersIntro')} ${cls('centerHead')}`));
}

/** Three cards about dues: a text and a photo that trade places at each step. */
function moveDues({ isWide, signal, one, all, jump }: Stage): void {
  const section = one(cls('dues'));
  const texts = all(cls('duesText'), section);
  const photos = all(cls('duesImage'), section);
  const slotA = css.slotA ?? 'slotA';
  const slotB = css.slotB ?? 'slotB';
  const placeOf = (slot: string) =>
    one(`${cls('duesSlot')}.${slot}`, section).getBoundingClientRect();
  const put = (card: Element | undefined, slot: string) => {
    card?.classList.remove(slotA, slotB);
    card?.classList.add(slot);
  };
  let current = 0;
  let layer = 2;
  /**
   * The move that each card is making. A new one ends only the last one of the same
   * card. The rise of the first card at the top of the part is not among them, so it
   * is still there after the menu took the page past this part.
   */
  const moves = new Map<Element, gsap.core.Tween>();
  const move = (card: Element, from: gsap.TweenVars, to: gsap.TweenVars) => {
    moves.get(card)?.kill();
    moves.set(card, gsap.fromTo(card, from, to));
  };
  texts.forEach((text, index) => {
    const isLeft = isWide && index % 2 === 0;
    put(text, isLeft ? slotA : slotB);
    put(photos[index], isLeft ? slotB : slotA);
    gsap.set([text, photos[index]], { autoAlpha: index === 0 ? 1 : 0 });
  });

  const show = (index: number) => {
    const text = texts[index];
    const photo = photos[index];
    if (index === current || text === undefined || photo === undefined) {
      return;
    }
    const was = current;
    current = index;
    const a = placeOf(slotA);
    const b = placeOf(slotB);
    const from = was % 2 === 1 ? a : b;
    const to = index % 2 === 1 ? a : b;
    layer += 1;
    gsap.set([photo, text], { zIndex: layer, autoAlpha: 1 });
    move(photo, isWide ? { x: from.left - to.left, y: from.top - to.top } : { x: width(), y: 0 }, {
      x: 0,
      y: 0,
      duration: 0.95,
      ease: 'power3.inOut',
    });
    gsap.fromTo(
      all('img', photo),
      { scale: 1.25 },
      { scale: 1, duration: 1.2, ease: 'power2.out', overwrite: true },
    );
    move(
      text,
      { y: () => height() },
      {
        y: 0,
        duration: 0.95,
        ease: 'power3.inOut',
        onComplete() {
          texts.forEach((other, otherIndex) => {
            if (otherIndex !== current) {
              gsap.set([other, photos[otherIndex]], { autoAlpha: 0 });
            }
          });
        },
      },
    );
    // With where they end: a card that is shown again before its lines arrived would
    // otherwise keep them where they were at that moment.
    gsap.fromTo(
      text.children,
      { y: 26, autoAlpha: 0 },
      {
        y: 0,
        autoAlpha: 1,
        duration: 0.6,
        stagger: 0.07,
        delay: 0.45,
        ease: 'power2.out',
        overwrite: true,
      },
    );
  };

  const held = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: '+=300%',
    pin: true,
    onUpdate: ({ progress }) => {
      show(progress < 0.3 ? 0 : progress < 0.64 ? 1 : 2);
    },
  });
  /** How far into the part each step is. */
  const STEPS = [0.12, 0.47, 0.86];
  for (const dot of all(`${cls('stepDots')} button`, section)) {
    dot.addEventListener(
      'click',
      () => {
        jump(held.start + (held.end - held.start) * (STEPS[Number(dot.dataset['step'])] ?? 0));
      },
      { signal },
    );
  }
  gsap.from([texts[0], photos[0]], {
    y: 120,
    stagger: 0.08,
    ease: 'none',
    scrollTrigger: { trigger: section, start: 'top bottom', end: 'top 20%', scrub: 0.4 },
  });
}

/**
 * One row of large words slides past a photo that grows to fill the screen.
 * Then the clock turns from one time to the next, and at each one the next
 * photo opens over the last, with its caption and its slip.
 */
function moveVisitors({ isWide, one, all }: Stage): void {
  const section = one(`section${cls('visitors')}`);
  const layers = all(cls('visitLayer'), section);
  const captions = all(`${cls('visitCaptions')} > div`, section);
  const slips = all(`${cls('passCard')} > div`, section);
  const rolls = all(cls('digitRoll'), section);
  const row = one(cls('marqueeRow'), section);
  const [first, second, third] = layers;
  if (first === undefined || second === undefined || third === undefined) {
    return;
  }
  const shade = one(cls('shade'), first);
  const panels = all(`${cls('visitHud')}, ${cls('passCard')}`, section);

  gsap.set(first, {
    clipPath: isWide ? 'inset(35% 41% 35.01% 41.02%)' : 'inset(38% 26% 38.01% 26.02%)',
  });
  gsap.set(second, { clipPath: 'inset(0% 50% 0.01% 50.02%)' });
  gsap.set(shade, { opacity: 0 });
  gsap.set(third, { clipPath: 'inset(50% 0% 50.01% 0.02%)' });
  gsap.set(captions.slice(1), { autoAlpha: 0, y: 50 });
  gsap.set(slips.slice(1), { rotationX: -180 });
  gsap.set(panels, { autoAlpha: 0, y: 80 });

  const timeline = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: section, start: 'top top', end: '+=620%', pin: true, scrub: 0.6 },
  });
  timeline
    .fromTo(row, { x: () => width() * 0.2 }, { x: () => -width() * 1.5, duration: 3.2 }, 0)
    .to(row, { opacity: 0.25, duration: 1 }, 1.6)
    .fromTo(all('img', first), { scale: 1.5 }, { scale: 1.05, duration: 2.4 }, 0.7)
    .to(first, { clipPath: FULL, duration: 1.6, ease: 'power1.inOut' }, 1.3)
    .to(shade, { opacity: 1, duration: 0.8 }, 2.2)
    .to(panels, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.12 }, 2.7);
  gsap.fromTo(
    row,
    { xPercent: 6 },
    {
      xPercent: 0,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'top top', scrub: true },
    },
  );
  const turnTo = (index: number, at: number) => {
    const layer = need(layers[index], 'photo of a visit');
    timeline
      .to(layer, { clipPath: FULL, duration: 1.3, ease: 'power1.inOut' }, at)
      .fromTo(all('img', layer), { scale: 1.3 }, { scale: 1.02, duration: 1.6 }, at)
      .to(
        rolls,
        { yPercent: -33.333 * index, duration: 0.8, stagger: 0.08, ease: 'power2.inOut' },
        at + 0.3,
      )
      .to(need(captions[index - 1], 'caption'), { autoAlpha: 0, y: -50, duration: 0.4 }, at + 0.2)
      .to(need(captions[index], 'caption'), { autoAlpha: 1, y: 0, duration: 0.5 }, at + 0.7)
      .to(
        need(slips[index - 1], 'slip'),
        { rotationX: 180, duration: 0.8, ease: 'power2.inOut' },
        at + 0.4,
      )
      .to(
        need(slips[index], 'slip'),
        { rotationX: 0, duration: 0.8, ease: 'power2.inOut' },
        at + 0.4,
      );
  };
  turnTo(1, 4.4);
  turnTo(2, 7);
  timeline.to({}, { duration: 0.8 });
}

/**
 * The village: the way to the lot is drawn, the camera comes down to the gate,
 * the barrier opens for the car, and the camera follows it to one door.
 * Returns how to put the village where the scroll is, for when it arrives late.
 */
function moveVillage({ one, all }: Stage, getVillage: () => VillageView | null): () => void {
  const section = one(cls('village'));
  const captions = all(cls('mapCaption'), section);
  const flight = { time: 0 };
  const show = () => {
    getVillage()?.show(momentAt(flight.time));
  };
  const timeline = gsap.timeline({
    defaults: { ease: 'none' },
    onUpdate: show,
    scrollTrigger: { trigger: section, start: 'top top', end: '+=560%', pin: true, scrub: 0.6 },
  });
  timeline
    .to(flight, { time: FLIGHT_END, duration: FLIGHT_END }, 0)
    .to({}, { duration: 0.9 }, 8.6)
    .to(one(cls('veil'), section), { yPercent: -97, duration: 1.7, ease: 'power1.inOut' }, 9.5)
    .to({}, { duration: 0.25 });
  const COMES = [0, 3.7, 8];
  const GOES = [1.5, 5.5];
  captions.forEach((caption, index) => {
    if (index > 0) {
      timeline.from(caption, { autoAlpha: 0, y: 60, duration: 0.6 }, COMES[index]);
    }
    if (index < 2) {
      timeline.to(caption, { autoAlpha: 0, y: -60, duration: 0.5 }, GOES[index]);
    }
  });
  timeline.to(all(cls('mapHint'), section), { autoAlpha: 0, duration: 0.4 }, 1.5);
  gsap.fromTo(
    all('canvas', section),
    { scale: 0.86 },
    {
      scale: 1,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'top top', scrub: true },
    },
  );
  return show;
}

/** How far into the officers' part the middle of each step is: the full photo, then three slides. */
const MIDDLES = [0.24, 0.39, 0.57, 0.75] as const;
const stepAt = (progress: number): number =>
  progress < 0.3 ? 0 : progress < 0.48 ? 1 : progress < 0.66 ? 2 : 3;
/** Where the page is in the middle of a step. */
const scrollOf = ({ start, end }: { start: number; end: number }, step: number): number =>
  start + (end - start) * (MIDDLES[step] ?? 0);

/**
 * For officers: a small photo grows to fill the screen, then becomes a tall
 * card with its text beside it. The next photo waits small beside the text and
 * takes its place, and the one before waits at the top left.
 */
function moveOfficers({ isWide, signal, one, all, jump, movedBy }: Stage): () => void {
  const section = one(cls('officers'));
  const photos = all(cls('frame'), section);
  const texts = all(cls('officerText'), section);
  const over = one(cls('officerOver'), section);
  const number = one(cls('officerNumber'), section);
  const count = one(cls('officerCount'), section);
  const veil = one(cls('veil'), section);
  const [firstPhoto] = photos;
  const MARGIN = 12;
  const { clamp } = gsap.utils;
  const thumbClass = css.isThumb ?? 'isThumb';
  const onPhotoClass = css.onPhoto ?? 'onPhoto';

  /** The tall card and what stands around it, from the size of the window. */
  const measure = () => {
    const room = height() - TOP - MARGIN;
    const cardWidth = Math.min(width() * 0.4, room * 0.8);
    const cardHeight = Math.min(room, cardWidth * 1.5);
    const thumbHeight = clamp(84, 150, cardHeight * 0.19);
    return {
      x: Math.max(width() * 0.19, 190),
      y: TOP + (room - cardHeight) / 2,
      width: cardWidth,
      height: cardHeight,
      thumbHeight,
      thumbWidth: thumbHeight * 0.8,
      gap: Math.max(28, width() * 0.04),
    };
  };
  const VARS = ['--tl', '--tb', '--tt', '--cb'];
  /** Tells the styles where the text and the counter go, beside the card. */
  const layOut = () => {
    if (!isWide) {
      return;
    }
    const card = measure();
    const below = height() - card.y - card.height;
    section.style.setProperty('--tl', `${String(Math.round(card.x + card.width + card.gap))}px`);
    section.style.setProperty('--tb', `${String(Math.round(below + card.thumbHeight + 20))}px`);
    section.style.setProperty('--tt', `${String(Math.round(card.y))}px`);
    section.style.setProperty('--cb', `${String(Math.round(below))}px`);
  };
  layOut();

  const places = {
    small: (): Frame =>
      isWide
        ? [width() * 0.4, height() * 0.36, width() * 0.2, height() * 0.28, 16]
        : [width() * 0.25, height() * 0.38, width() * 0.5, height() * 0.24, 14],
    full: (): Frame => [0, 0, width(), height(), 0],
    main: (): Frame => {
      if (!isWide) {
        return [16, TOP, width() - 32, height() * 0.44 - 52, 16];
      }
      const card = measure();
      return [card.x, card.y, card.width, card.height, 18];
    },
    next: (): Frame => {
      if (!isWide) {
        return [width() - 16 - 72, height() * 0.44 + 30, 72, 86, 10];
      }
      const card = measure();
      return [
        card.x + card.width + card.gap,
        card.y + card.height - card.thumbHeight,
        card.thumbWidth,
        card.thumbHeight,
        12,
      ];
    },
    prev: (): Frame => {
      if (!isWide) {
        return [16, -110, 72, 86, 10];
      }
      const card = measure();
      return [card.x - 14 - card.thumbWidth, card.y, card.thumbWidth, card.thumbHeight, 12];
    },
  };
  type Place = keyof typeof places;
  const beforeAlpha = isWide ? 1 : 0;
  /** Where each of the three photos is at each step: 0 is the full photo, 1 to 3 are the slides. */
  const planOf = (at: number): readonly (readonly [Place, number])[] => {
    if (at < 1) {
      return [
        ['full', 1],
        ['next', 0],
        ['next', 0],
      ];
    }
    if (at === 1) {
      return [
        ['main', 1],
        ['next', 1],
        ['next', 0],
      ];
    }
    if (at === 2) {
      return [
        ['prev', beforeAlpha],
        ['main', 1],
        ['next', 1],
      ];
    }
    return [
      ['prev', 0],
      ['prev', beforeAlpha],
      ['main', 1],
    ];
  };

  let current = 0;
  let isMoving = false;
  /** How far into the part the scroll is. */
  let scrolled = 0;
  gsap.set(firstPhoto ?? null, frameAt(places.small()));
  gsap.set(photos.slice(1), frameAt(places.next(), 0));
  gsap.set(texts, { autoAlpha: 0 });
  gsap.set([over, count], { autoAlpha: 0 });

  /** While the full photo shows, it and the line over it follow the scroll. */
  const frameNow = (): Frame =>
    between(places.small(), places.full(), smooth(Math.min(1, scrolled / 0.18)));
  const showLine = () => {
    const line = share((scrolled - 0.18) / 0.05);
    gsap.set(over, { autoAlpha: line, y: (1 - line) * 40 });
  };
  const follow = () => {
    gsap.set(firstPhoto ?? null, frameAt(frameNow()));
    showLine();
  };

  /**
   * From a slide back to the full photo. Where the photo ends moves with the scroll meanwhile,
   * so a reader who leaves the part at once, or whom the menu takes past it, does not see it
   * fill the screen.
   */
  let back: gsap.core.Tween | null = null;
  const goBack = (photo: HTMLElement) => {
    const from: Frame = [
      photo.offsetLeft,
      photo.offsetTop,
      photo.offsetWidth,
      photo.offsetHeight,
      Number(gsap.getProperty(photo, 'borderTopLeftRadius')),
    ];
    const alpha = Number(gsap.getProperty(photo, 'opacity'));
    const way = { part: 0 };
    gsap.killTweensOf([photo, over]);
    back = gsap.to(way, {
      part: 1,
      duration: 0.95,
      ease: 'power3.inOut',
      onUpdate() {
        const { part } = way;
        gsap.set(photo, frameAt(between(from, frameNow(), part), alpha + (1 - alpha) * part));
        showLine();
      },
      onComplete() {
        isMoving = false;
        follow();
      },
    });
  };

  const show = (at: number) => {
    if (at === current) {
      return;
    }
    current = at;
    isMoving = true;
    back?.kill();
    back = null;
    photos.forEach((photo, index) => {
      photo.classList.toggle(thumbClass, at > 0 && index !== at - 1);
    });
    planOf(at).forEach(([place, alpha], index) => {
      const photo = photos[index];
      if (photo === undefined) {
        return;
      }
      gsap.set(photo, { zIndex: place === 'main' || place === 'full' ? 2 : 3 });
      if (place === 'full') {
        goBack(photo);
        return;
      }
      gsap.to(photo, {
        ...frameAt(places[place](), alpha),
        duration: 0.95,
        ease: 'power3.inOut',
        overwrite: true,
        ...(index === 0
          ? {
              onComplete: () => {
                isMoving = false;
              },
            }
          : {}),
      });
    });
    if (at > 0) {
      gsap.to(over, { autoAlpha: 0, duration: 0.3, overwrite: true });
    }
    texts.forEach((text, index) => {
      if (index === at - 1) {
        gsap.set(text, { autoAlpha: 1 });
        gsap.fromTo(
          text.children,
          { y: 28, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.6,
            stagger: 0.08,
            delay: 0.4,
            ease: 'power2.out',
            overwrite: true,
          },
        );
      } else {
        gsap.to(text, { autoAlpha: 0, duration: 0.25, overwrite: true });
      }
    });
    gsap.to(count, { autoAlpha: at === 0 ? 0 : 1, duration: 0.3 });
    if (at > 0) {
      number.textContent = `0${String(at)}`;
    }
  };

  /**
   * One swipe goes one step at most. A phone lets the page glide far after a quick swipe, and
   * this part stands still meanwhile, so the slides would seem to change by themselves.
   * The page waits in the middle of the step. Nobody sees it go there, as the part is held.
   */
  let stepAtTouch = 0;
  const held = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: '+=540%',
    pin: true,
    onRefresh() {
      layOut();
      if (current > 0 && !isMoving) {
        planOf(current).forEach(([place, alpha], index) => {
          gsap.set(photos[index] ?? null, frameAt(places[place](), alpha));
        });
      }
    },
    onUpdate(part) {
      const wanted = stepAt(part.progress);
      const mover = movedBy();
      const step = mover === 'other' ? wanted : clamp(stepAtTouch - 1, stepAtTouch + 1, wanted);
      const isTooFar = step !== wanted;
      if (isTooFar && mover === 'glide') {
        window.scrollTo(0, scrollOf(part, step));
      }
      const progress = isTooFar ? (MIDDLES[step] ?? 0) : part.progress;
      scrolled = progress;
      show(step);
      section.classList.toggle(onPhotoClass, current === 0 && progress > 0.1);
      gsap.set(veil, { yPercent: -97 * smooth(share((progress - 0.84) / 0.15)) });
      if (progress === 0) {
        // Above the part, nobody waits for a photo that is still on its way.
        back?.progress(1);
      }
      if (current === 0 && !isMoving) {
        follow();
      }
    },
  });
  window.addEventListener(
    'touchstart',
    () => {
      stepAtTouch = current;
    },
    { passive: true, signal },
  );
  window.addEventListener(
    'touchend',
    () => {
      // A long drag can end further than the step on show.
      if (held.isActive && stepAt(held.progress) !== current) {
        window.scrollTo(0, scrollOf(held, current));
      }
    },
    { passive: true, signal },
  );
  photos.forEach((photo, index) => {
    photo.addEventListener(
      'click',
      () => {
        // Only a small photo leads somewhere: the one before or the one after.
        if (current > 0 && index !== current - 1) {
          jump(scrollOf(held, index + 1));
        }
      },
      { signal },
    );
  });

  return () => {
    back?.kill();
    section.classList.remove(onPhotoClass);
    for (const photo of photos) {
      photo.classList.remove(thumbClass);
    }
    for (const name of VARS) {
      section.style.removeProperty(name);
    }
    number.textContent = '01';
  };
}

/** The last photo opens from a small frame, and the foot of the page comes up. */
function moveEnding({ one, all }: Stage): void {
  const ending = one(cls('ending'));
  const photo = all(`:scope > ${cls('photo')}`, ending);
  gsap.fromTo(
    photo,
    { clipPath: 'inset(16% 22% 16.01% 22.02%)' },
    {
      clipPath: FULL,
      ease: 'none',
      scrollTrigger: { trigger: ending, start: 'top 90%', end: 'top top', scrub: true },
    },
  );
  gsap.from(all(cls('shade'), ending), {
    opacity: 0,
    ease: 'none',
    scrollTrigger: { trigger: ending, start: 'top 60%', end: 'top top', scrub: true },
  });
  gsap.fromTo(
    all(`:scope > ${cls('photo')} img`, ending),
    { scale: 1.35 },
    {
      scale: 1,
      ease: 'none',
      scrollTrigger: { trigger: ending, start: 'top bottom', end: 'bottom bottom', scrub: true },
    },
  );
  riseWords(one('h2', ending), ending, 'top 25%', { duration: 1.1, stagger: 0.1 });
  gsap.from(all(`li, ${cls('notYet')}`, ending), {
    y: 40,
    autoAlpha: 0,
    duration: 0.8,
    stagger: 0.12,
    ease: 'power3.out',
    scrollTrigger: { trigger: ending, start: 'top 25%' },
  });
  const footer = one(cls('footer'));
  gsap.from(cls('footerPanel'), {
    y: 80,
    autoAlpha: 0,
    duration: 1,
    ease: 'power3.out',
    scrollTrigger: { trigger: footer, start: 'top 80%' },
  });
  gsap.from(
    all(`${cls('wordmark')}, ${cls('footerMiddle')} p, ${cls('footerColumns')} > div`, footer),
    {
      y: 36,
      autoAlpha: 0,
      duration: 0.8,
      stagger: 0.1,
      delay: 0.2,
      ease: 'power3.out',
      scrollTrigger: { trigger: footer, start: 'top 70%' },
    },
  );
}
