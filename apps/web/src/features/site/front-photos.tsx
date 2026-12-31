import css from './front-page.module.css';

/** Every photo of the home page, in up to three widths, as Vite names the files in a build. */
const FILES: Record<string, string> = import.meta.glob('./photos/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const WIDTHS = [1000, 1600, 2400] as const;

/** What a photo shows, for people who cannot see it, and which part of it must stay in view. */
const PHOTOS = {
  house: ['A house with its lights on at dusk', '50% 60%'],
  path: ['A path to a pink house', '50% 50%'],
  park: ['A family on a park bench', '50% 50%'],
  vine: ['A house behind bougainvillea and palms', '50% 50%'],
  home: ['A clubhouse with a red roof and a trimmed garden', '50% 42%'],
  table: ['A family at a table at home', '50% 50%'],
  pool: ['A lit pavilion by a pool, with palms, at nightfall', '50% 60%'],
  street: ['A quiet street at sunset', '50% 50%'],
  palm: ['A modern house of stone and wood, with palms in the garden', '50% 60%'],
  bloom: ['A garden gate under bougainvillea', '50% 50%'],
  fam: ['Three generations of a family, dressed in white', '50% 50%'],
  white: ['A dark gate between white walls and trees', '50% 50%'],
  hand: ['A hand holding a phone', '60% 40%'],
  booth: ['The entrance of a gated village, with a guard booth and a barrier', '62% 62%'],
  dinner: ['Friends around a dinner table at home', '50% 45%'],
  lawn: ['A family sitting close together on a lawn', '66% 50%'],
} as const;

export type PhotoName = keyof typeof PHOTOS;

/** How wide the photo is drawn, for the browser to pick a file. */
export const SIZES = {
  whole: '100vw',
  half: '(min-width: 760px) 50vw, 100vw',
  small: '(min-width: 760px) 20vw, 40vw',
} as const;

const fileOf = (name: PhotoName, width: number): string | undefined =>
  FILES[`./photos/${name}-${String(width)}.webp`];

/**
 * One photo. The browser fetches it when the reader gets near, except the
 * first one of the page, which it needs at once.
 */
export function Photo({
  name,
  sizes = SIZES.whole,
  isFirst = false,
  isBare = false,
  className,
}: {
  readonly name: PhotoName;
  readonly sizes?: string;
  readonly isFirst?: boolean;
  /** Without the frame around it, where the part has its own. */
  readonly isBare?: boolean;
  readonly className?: string | undefined;
}) {
  const [alt, position] = PHOTOS[name];
  const files = WIDTHS.flatMap((width) => {
    const file = fileOf(name, width);
    return file === undefined ? [] : [`${file} ${String(width)}w`];
  });
  const image = (
    <img
      src={fileOf(name, 1600) ?? fileOf(name, 1000)}
      srcSet={files.join(', ')}
      sizes={sizes}
      alt={alt}
      decoding="async"
      loading={isFirst ? 'eager' : 'lazy'}
      fetchPriority={isFirst ? 'high' : 'auto'}
      // Where the photo is cut differs from photo to photo.
      style={{ objectPosition: position }}
    />
  );
  return isBare ? (
    image
  ) : (
    <figure className={className === undefined ? css.photo : `${css.photo} ${className}`}>
      {image}
    </figure>
  );
}
