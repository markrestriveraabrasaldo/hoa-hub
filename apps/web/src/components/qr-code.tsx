import { encodeQR } from 'qr';
import { useMemo } from 'react';
import styles from './qr-code.module.css';

/** The white edge a scanner needs around the code, in squares. */
const EDGE = 4;

/** A QR code that opens a link. Dark on white in every theme, or some cameras can't read it. */
export function QrCode({ link, label }: { readonly link: string; readonly label: string }) {
  const { size, path } = useMemo(() => drawingOf(link), [link]);
  return (
    <svg
      role="img"
      aria-label={label}
      className={styles.code}
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      shapeRendering="crispEdges"
    >
      <path d={path} />
    </svg>
  );
}

/** One square for every dark spot. */
function drawingOf(link: string): { size: number; path: string } {
  const rows = encodeQR(link, 'raw', { border: EDGE });
  return {
    size: rows.length,
    path: rows
      .flatMap((row, y) =>
        row.map((isDark, x) => (isDark ? `M${String(x)} ${String(y)}h1v1h-1z` : '')),
      )
      .join(''),
  };
}
