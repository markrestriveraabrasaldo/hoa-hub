// `pathLength` lets a tab draw the lines with one motion, however long they are.
const ICONS = {
  bell: (
    <>
      <path pathLength="1" d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4z" />
      <path pathLength="1" d="M10 21h4" />
    </>
  ),
  bell_off: (
    <>
      <path pathLength="1" d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4z" />
      <path pathLength="1" d="M10 21h4M4 4l16 16" />
    </>
  ),
  box: <path pathLength="1" d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9" />,
  eye: (
    <>
      <path pathLength="1" d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" />
      <circle pathLength="1" cx="12" cy="12" r="2.5" />
    </>
  ),
  google: <path pathLength="1" d="M20 12h-8M20 12a8 8 0 1 1-2.6-5.9" />,
  hat: <path pathLength="1" d="M3 17h18M5 17a7 7 0 0 1 14 0M10 10V6h4v4" />,
  tool: (
    <path
      pathLength="1"
      d="M14 6a4 4 0 0 1 5-3l-2 3 1 2 3 1a4 4 0 0 1-6 3l-8 9-3-3 9-8a4 4 0 0 1 1-4z"
    />
  ),
  bill: (
    <>
      <path pathLength="1" d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path pathLength="1" d="M9 8h6M9 12h6" />
    </>
  ),
  change: (
    <path
      pathLength="1"
      d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"
    />
  ),
  crop: <path pathLength="1" d="M6 2v16h16M2 6h16v16" />,
  larger: <path pathLength="1" d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />,
  copy: <path pathLength="1" d="M9 9h11v11H9zM15 9V4H4v11h5" />,
  corners: <path pathLength="1" d="M5 6l13-2 2 14-14 2z" />,
  folder: <path pathLength="1" d="M3 6h6l2 3h10v10H3z" />,
  gate: (
    <>
      <path pathLength="1" d="M4 21V5M20 21V5M4 9h16M4 16h16" />
      <path pathLength="1" d="M9.5 9v7M14.5 9v7" />
    </>
  ),
  key: (
    <>
      <circle pathLength="1" cx="8" cy="12" r="4" />
      <path pathLength="1" d="M12 12h9M17 12v4M21 12v3" />
    </>
  ),
  link: (
    <>
      <path pathLength="1" d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1 1" />
      <path pathLength="1" d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1-1" />
    </>
  ),
  lock: (
    <>
      <rect pathLength="1" x="5" y="11" width="14" height="9" />
      <path pathLength="1" d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  mail: (
    <>
      <path pathLength="1" d="M3 6h18v12H3z" />
      <path pathLength="1" d="M3 7l9 7 9-7" />
    </>
  ),
  list: <path pathLength="1" d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />,
  house: <path pathLength="1" d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  megaphone: (
    <>
      <path pathLength="1" d="M4 10v4h3l8 4V6l-8 4z" />
      <path pathLength="1" d="M18 9.5a3.6 3.6 0 0 1 0 5M7.5 14v5h2.8v-3.6" />
    </>
  ),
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
  plus: <path pathLength="1" d="M4 4h16v16H4zM12 8v8M8 12h8" />,
  phone: (
    <path
      pathLength="1"
      d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"
    />
  ),
  picture: <path pathLength="1" d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4" />,
  pin: (
    <>
      <path pathLength="1" d="M12 21s7-6.5 7-11a7 7 0 0 0-14 0c0 4.500 7 11 7 11z" />
      <circle pathLength="1" cx="12" cy="10" r="2" />
    </>
  ),
  pointer: <path pathLength="1" d="M5 3l14 8-6 2-3 6z" />,
  road: <path pathLength="1" d="M7 21L10 3M17 21L14 3M12 6v2M12 12v2M12 18v2" />,
  share: <path pathLength="1" d="M12 15V3M8 7l4-4 4 4M7 10H5v11h14V10h-2" />,
  split: <path pathLength="1" d="M4 5h16v14H4zM12 5v14M4 12h16" />,
  undo: <path pathLength="1" d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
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
  tick: <path pathLength="1" d="M5 13l4 4L19 7" />,
  trash: <path pathLength="1" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
} as const;

export type IconName = keyof typeof ICONS;

/** An icon beside words that say the same, such as on a bottom tab, so a screen reader skips it. */
export function TabIcon({ name }: { readonly name: IconName }) {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      {ICONS[name]}
    </svg>
  );
}
