// `pathLength` lets a tab draw the lines with one motion, however long they are.
const ICONS = {
  bill: (
    <>
      <path pathLength="1" d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path pathLength="1" d="M9 8h6M9 12h6" />
    </>
  ),
  gate: (
    <>
      <path pathLength="1" d="M4 21V5M20 21V5M4 9h16M4 16h16" />
      <path pathLength="1" d="M9.5 9v7M14.5 9v7" />
    </>
  ),
  list: <path pathLength="1" d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />,
  house: <path pathLength="1" d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  map: (
    <>
      <path pathLength="1" d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" />
      <path pathLength="1" d="M9 4v14M15 6v14" />
    </>
  ),
  more: (
    <>
      <circle pathLength="1" cx="5" cy="12" r="1.5" />
      <circle pathLength="1" cx="12" cy="12" r="1.5" />
      <circle pathLength="1" cx="19" cy="12" r="1.5" />
    </>
  ),
  pass: (
    <>
      <rect pathLength="1" x="3" y="6" width="18" height="12" rx="2" />
      <path d="M8 6v12" strokeDasharray="2 2" />
      <path pathLength="1" d="M12 10h5M12 14h3" />
    </>
  ),
  person: (
    <>
      <circle pathLength="1" cx="12" cy="8" r="4" />
      <path pathLength="1" d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
} as const;

export type IconName = keyof typeof ICONS;

/** The icon over the word on a bottom tab. The word says the same, so a screen reader skips it. */
export function TabIcon({ name }: { readonly name: IconName }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      {ICONS[name]}
    </svg>
  );
}
