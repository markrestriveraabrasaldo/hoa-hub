import { useLayoutEffect, useRef, useState } from 'react';
import styles from './close-look.module.css';

/**
 * A photo over the whole screen. A press zooms in on the place that was
 * pressed. Then the browser scrolls it.
 */
export function CloseLook({
  url,
  alt,
  onExpired,
}: {
  readonly url: string;
  readonly alt: string;
  /** A link to a photo works for a minute. Asks for a new one. */
  readonly onExpired: () => void;
}) {
  const hasAsked = useRef(false);
  const [isClose, setIsClose] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const pressed = useRef({ x: 0.5, y: 0.5 });
  // Only when it zooms, so that it stays where the person has scrolled it.
  useLayoutEffect(() => {
    const box = view.current;
    if (box !== null && isClose) {
      box.scrollLeft = pressed.current.x * box.scrollWidth - box.clientWidth / 2;
      box.scrollTop = pressed.current.y * box.scrollHeight - box.clientHeight / 2;
    }
  }, [isClose]);
  return (
    <div ref={view} className={styles.view}>
      <button
        type="button"
        aria-label={isClose ? 'Zoom out' : 'Zoom in'}
        className={isClose ? styles.close : undefined}
        onClick={({ clientX, clientY, currentTarget, detail }) => {
          const { left, top, width, height } = currentTarget.getBoundingClientRect();
          // The keyboard presses no place.
          pressed.current =
            detail === 0 || width === 0 || height === 0
              ? { x: 0.5, y: 0 }
              : { x: (clientX - left) / width, y: (clientY - top) / height };
          setIsClose(!isClose);
        }}
      >
        <img
          src={url}
          alt={alt}
          onError={() => {
            // A new link, and only once, because a photo that is gone fails each time.
            if (!hasAsked.current) {
              hasAsked.current = true;
              onExpired();
            }
          }}
        />
      </button>
    </div>
  );
}
