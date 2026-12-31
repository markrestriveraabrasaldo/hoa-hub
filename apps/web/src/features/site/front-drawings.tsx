/** Small drawings of the home page that are made up here: nothing in them is real data. */

/** The same "random" numbers on every visit, so the drawings never change. */
function steadyNumbers(start: number): () => number {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const QR_SIZE = 21;

function qrDots(): string {
  const next = steadyNumbers(7);
  let dots = '';
  for (let y = 0; y < QR_SIZE; y += 1) {
    for (let x = 0; x < QR_SIZE; x += 1) {
      const isCorner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      // Every cell asks for a number, so the pattern is the one of the sample.
      const isDark = next() > 0.52;
      if (!isCorner && isDark) {
        dots += `M${String(x)} ${String(y)}h1v1h-1z`;
      }
    }
  }
  return dots;
}

const QR_DOTS = qrDots();
const QR_CORNERS = [
  [0.5, 0.5],
  [14.5, 0.5],
  [0.5, 14.5],
] as const;

/** Something that looks like the QR code of a pass. It leads nowhere. */
export function SampleQr() {
  return (
    <svg viewBox="0 0 21 21" aria-hidden="true" fill="currentColor">
      <path d={QR_DOTS} />
      {QR_CORNERS.map(([x, y]) => (
        <g key={`${String(x)} ${String(y)}`}>
          <path d={`M${String(x)} ${String(y)}h6v6h-6z`} fill="none" stroke="currentColor" />
          <path d={`M${String(x + 2)} ${String(y + 2)}h2v2h-2z`} />
        </g>
      ))}
    </svg>
  );
}

const FIRST_ANGLE = 2.14;
const LOT_ANGLE = 0.0925;
const ROWS = [
  [560, 660],
  [730, 830],
  [830, 930],
] as const;
const ROAD = 695;
/** The lot the way leads to: the ninth of the middle row. */
const OWN = { inner: 730, index: 8 };

const point = (radius: number, angle: number): string =>
  `${(500 + radius * Math.cos(angle)).toFixed(1)} ${(1010 - radius * Math.sin(angle)).toFixed(1)}`;

/**
 * The village as a flat drawing, for a device that cannot draw it in 3D: three
 * rows of lots along a street that bends, and the way from the gate to one lot.
 */
export function FlatVillage({ className }: { readonly className?: string | undefined }) {
  const turn = FIRST_ANGLE - 8.5 * LOT_ANGLE;
  const [gateX = '0', gateY = '0'] = point(ROAD, FIRST_ANGLE).split(' ');
  return (
    <svg
      className={className}
      viewBox="0 60 1000 480"
      role="img"
      aria-label="A map of lots, with the way from the gate to one of them"
    >
      <path
        d={`M${point(ROAD, FIRST_ANGLE + 0.1)}A${String(ROAD)} ${String(ROAD)} 0 0 1 ${point(ROAD, FIRST_ANGLE - 12 * LOT_ANGLE - 0.1)}`}
        fill="none"
        stroke="var(--evening-fern)"
        strokeWidth="66"
      />
      {ROWS.flatMap(([inner, outer]) =>
        Array.from({ length: 12 }, (_, index) => {
          const from = FIRST_ANGLE - index * LOT_ANGLE;
          const to = from - LOT_ANGLE;
          const isOwn = inner === OWN.inner && index === OWN.index;
          return (
            <path
              key={`${String(inner)} ${String(index)}`}
              d={`M${point(inner, from)}A${String(inner)} ${String(inner)} 0 0 1 ${point(inner, to)}L${point(outer, to)}A${String(outer)} ${String(outer)} 0 0 0 ${point(outer, from)}Z`}
              fill={isOwn ? 'var(--color-gold)' : 'var(--color-brand)'}
              stroke="var(--evening-mist)"
              strokeWidth="1.5"
            />
          );
        }),
      )}
      <path
        d={`M${point(ROAD, FIRST_ANGLE)}A${String(ROAD)} ${String(ROAD)} 0 0 1 ${point(ROAD, turn)}L${point(752, turn)}`}
        fill="none"
        stroke="var(--color-on-brand)"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <circle cx={gateX} cy={gateY} r="11" fill="var(--color-on-brand)" />
    </svg>
  );
}
