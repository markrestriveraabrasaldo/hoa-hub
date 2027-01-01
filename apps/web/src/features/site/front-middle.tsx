import type { ReactNode, RefObject } from 'react';
import type { HomeText, SiteDetails } from '../../hooks/use-site.ts';
import { FlatVillage, SampleQr } from './front-drawings.tsx';
import css from './front-page.module.css';
import { Photo, type PhotoName, SIZES } from './front-photos.tsx';
import { Label, Words } from './front-top.tsx';
import { Filled } from './site-text.tsx';

const two = (n: number): string => String(n).padStart(2, '0');

/** A light page with one centered heading, then who the app is for and what an HOA can count on. */
export function Idea({
  home,
  details,
}: {
  readonly home: HomeText;
  readonly details: SiteDetails;
}) {
  return (
    <>
      <section className={`${css.idea} ${css.light}`}>
        <div className={css.centerHead}>
          <Label>The idea</Label>
          <h2>
            <Filled text={home.ideaTitle} details={details} />
          </h2>
          <p className={css.lede}>{home.ideaText}</p>
        </div>
      </section>
      <section className={`${css.who} ${css.light}`} data-part="who">
        <div className={css.whoHead}>
          <Label>Who it is for</Label>
          <h2>
            <Words text={home.whoTitle} />
          </h2>
        </div>
        <div data-rows>
          {home.who.map(({ title, text }, index) => (
            <div key={title} className={css.whoRow}>
              <span className={css.number}>{two(index + 1)}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>
      <div className={css.band} aria-hidden="true" />
      <section className={css.trust}>
        <div className={css.trustHead}>
          <Label>What you can count on</Label>
          <h2>
            <Words text={home.trustTitle} />
          </h2>
        </div>
        <div className={css.trustGrid}>
          {home.trust.map(({ title, text }, index) => (
            <div key={title} className={css.trustItem}>
              <span className={css.number}>{two(index + 1)}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/** Made-up samples of what the app shows, one for each card about dues. */
const DUES_SAMPLES: readonly ReactNode[] = [
  <div key="bill" className={css.bill}>
    <div>
      <span>October</span>
      <span className={css.paid}>Paid</span>
    </div>
    <div>
      <span>November</span>
      <span className={css.paid}>Paid</span>
    </div>
    <div>
      <span>December</span>
      <span>₱1,500</span>
    </div>
  </div>,
  <div key="receipt" className={css.tick}>
    <span>
      <b>₱1,500</b>December dues, receipt sent
    </span>
    <i>Confirmed</i>
  </div>,
  <div key="office" className={css.tick}>
    <span>
      <b>HOA office</b>Monday to Friday, 8 AM to 5 PM
    </span>
    <span>
      <u>Call</u>
      <u>Email</u>
    </span>
  </div>,
];
const DUES_LABELS = ['Dues', 'Dues', 'The office'];
const DUES_PHOTOS: readonly PhotoName[] = ['palm', 'table', 'home'];

/** Three cards about dues and the office: a text and a photo that trade places as the reader goes down. */
export function Dues({ home, isCalm }: { readonly home: HomeText; readonly isCalm: boolean }) {
  if (isCalm) {
    return (
      <section className={css.duesStill} data-part="dues">
        <div className={css.frame}>
          {DUES_PHOTOS.map((name) => (
            <Photo key={name} name={name} />
          ))}
        </div>
        <div className={css.duesText}>
          <Label>Dues and the office</Label>
          <div>
            {home.dues.map(({ title, text }, index) => (
              <div key={title} className={css.duesBlock}>
                <h2>{title}</h2>
                <p>{text}</p>
                {DUES_SAMPLES[index]}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={`${css.fullScreen} ${css.dues}`} data-part="dues">
      <i className={`${css.duesSlot} ${css.slotA}`} />
      <i className={`${css.duesSlot} ${css.slotB}`} />
      {home.dues.flatMap(({ title, text }, index) => [
        <div
          key={`text ${title}`}
          // The second card is the bill, which has its own look.
          className={`${css.duesCard} ${css.duesText} ${index === 1 ? css.duesText1 : ''}`}
        >
          <Label>{DUES_LABELS[index] ?? 'Dues'}</Label>
          <h2>{title}</h2>
          {DUES_SAMPLES[index]}
          <div className={css.duesFoot}>
            <span className={css.stepDots}>
              {home.dues.map((step, stepIndex) => (
                <button
                  key={step.title}
                  type="button"
                  data-step={stepIndex}
                  aria-label={`Step ${String(stepIndex + 1)} of ${String(home.dues.length)}`}
                  aria-current={stepIndex === index ? 'step' : undefined}
                  className={stepIndex === index ? css.on : undefined}
                >
                  {two(stepIndex + 1)}
                </button>
              ))}
            </span>
            <p>{text}</p>
          </div>
        </div>,
        <Photo
          key={`photo ${title}`}
          name={DUES_PHOTOS[index] ?? 'palm'}
          sizes={SIZES.half}
          className={`${css.duesCard} ${css.duesImage}`}
        />,
      ])}
    </section>
  );
}

const WORDS = ['Dues', 'Visitors', 'The map', 'The office'];
const VISIT_PHOTOS: readonly PhotoName[] = ['hand', 'booth', 'dinner'];
/** The evening of one made-up visit: the pass is made, scanned at the gate, and the resident is told. */
const VISIT_TIMES = ['5:40', '6:55', '6:56'];
const VISIT_SLIPS: readonly ReactNode[] = [
  <>
    <span>
      <b>Ana Reyes</b>Today, 6 PM to 10 PM
    </span>
    <SampleQr />
  </>,
  <>
    <span>
      <b>Ana Reyes</b>South Gate
    </span>
    <i>Valid</i>
  </>,
  <span key="here">
    <b>Ana Reyes is here</b>Let in at South Gate
  </span>,
];

/** One digit of the clock for each step, stacked, so that the clock can roll from one time to the next. */
function Roll({ digits }: { readonly digits: readonly string[] }) {
  return (
    <span className={css.digit}>
      <span className={css.digitRoll}>
        {digits.map((digit, index) => (
          // The same digit can come twice. Its place is what it is.
          <i key={index}>{digit}</i>
        ))}
      </span>
    </span>
  );
}

/** One digit of each of the three times, for a roll of the clock. */
const column = (at: number) => VISIT_TIMES.map((time) => time.replace(':', '').charAt(at));

/** How a visitor gets in, told by the clock: three photos that open one over the other. */
export function Visitors({ home, isCalm }: { readonly home: HomeText; readonly isCalm: boolean }) {
  if (isCalm) {
    return (
      <div className={`${css.scenes} ${css.visitors}`} data-part="visitors">
        {home.visitors.map(({ title, text }, index) => (
          <section key={title} className={css.scene}>
            <Photo name={VISIT_PHOTOS[index] ?? 'hand'} />
            <div className={css.inner}>
              <div className={css.sceneTime}>
                {VISIT_TIMES[index]} <small>PM</small>
              </div>
              <h2>{title}</h2>
              <p>{text}</p>
              <div className={css.sceneSlip}>{VISIT_SLIPS[index]}</div>
            </div>
          </section>
        ))}
      </div>
    );
  }
  return (
    <section className={`${css.fullScreen} ${css.visitors}`} data-part="visitors">
      <div className={css.marquee}>
        <div className={css.marqueeRow} aria-hidden="true">
          {[...WORDS, ...WORDS].map((word, index) => (
            // The row says the same four words twice.
            <span key={index}>{word}</span>
          ))}
        </div>
      </div>
      {VISIT_PHOTOS.map((name) => (
        <div key={name} className={css.visitLayer}>
          <Photo name={name} />
          <div className={css.shade} />
        </div>
      ))}
      <div className={css.visitHud}>
        <div className={css.label}>
          <b>Visitors</b>
          <span className={css.visitCount} aria-hidden="true">
            <Roll digits={['01', '02', '03']} /> / 03
          </span>
        </div>
        <span className={css.srOnly}>From 5:40 to 6:56 in the evening</span>
        <div className={css.clock} aria-hidden="true">
          <Roll digits={column(0)} />
          <span>:</span>
          <Roll digits={column(1)} />
          <Roll digits={column(2)} />
          <small>PM</small>
        </div>
        <div className={css.visitCaptions}>
          {home.visitors.map(({ title, text }) => (
            <div key={title}>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </div>
      <div className={css.passCard}>
        {VISIT_SLIPS.map((slip, index) => (
          // Three fixed slips.
          <div key={index}>{slip}</div>
        ))}
      </div>
    </section>
  );
}

const VILLAGE_IN_WORDS =
  'A village at night, seen from above, then from its gate, then at the door of one house';

/** In 3D, as a film for a device that draws 3D too slowly, or as a flat drawing. */
export type VillageLook = 'scene' | 'film' | 'flat';

/**
 * The village in 3D, from above, then from its gate, then at one door. A slow
 * device gets the same as a film, and one without 3D the flat drawing. People who ask for less motion get
 * the view from above and the first caption.
 */
export function Village({
  home,
  isCalm,
  look,
  canvas,
  film,
}: {
  readonly home: HomeText;
  readonly isCalm: boolean;
  readonly look: VillageLook;
  readonly canvas: RefObject<HTMLCanvasElement | null>;
  readonly film: RefObject<HTMLCanvasElement | null>;
}) {
  const isFlat = look === 'flat';
  const captions = isCalm ? home.map.slice(0, 1) : home.map;
  return (
    <section
      className={`${css.fullScreen} ${css.village} ${isFlat ? css.flat : ''}`}
      data-part="map"
    >
      {isFlat ? (
        <FlatVillage />
      ) : (
        <>
          <canvas ref={canvas} hidden={look === 'film'}>
            {VILLAGE_IN_WORDS}
          </canvas>
          <canvas ref={film} hidden={look === 'scene'}>
            {VILLAGE_IN_WORDS}
          </canvas>
        </>
      )}
      {captions.map(({ title, text }, index) => (
        <div key={title} className={css.mapCaption}>
          <Label count={`${two(index + 1)} / ${two(home.map.length)}`}>The map</Label>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      ))}
      {isFlat ? null : (
        <span className={css.mapHint}>
          {isCalm ? null : (
            <>
              Scroll to enter
              <br />
            </>
          )}
          {look === 'scene' ? 'Drag to look around' : null}
        </span>
      )}
      <div className={css.veil} />
    </section>
  );
}
