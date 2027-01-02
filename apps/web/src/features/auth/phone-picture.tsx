import styles from './ask-page.module.css';

const ICON = '/icons/icon-192.png';

/** The picture of a page that asks something after sign-in: a phone with the app on its Home Screen, or with a notification. */
export function PhonePicture({ shows }: { readonly shows: 'home_screen' | 'notification' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 328 168" className={styles.picture}>
      <g fill="var(--color-surface)" stroke="var(--color-brand)" strokeWidth="2.5">
        <path d="M77 167V42a24 24 0 0 1 24-24h126a24 24 0 0 1 24 24v125" />
        <path d="M0 167h328" strokeWidth="1.5" />
      </g>
      <path d="M146 30h36" stroke="var(--color-brand)" strokeWidth="5" strokeLinecap="round" />
      {shows === 'home_screen' ? <HomeScreen /> : <Notification />}
    </svg>
  );
}

const ROWS = [48, 90, 132];

function HomeScreen() {
  return (
    <>
      <g fill="var(--color-tint)">
        {ROWS.map((y) => (
          <g key={y}>
            <rect x="92" y={y} width="30" height="30" rx="8" />
            <rect x="206" y={y} width="30" height="30" rx="8" />
          </g>
        ))}
      </g>
      <rect
        x="129"
        y="66"
        width="70"
        height="70"
        rx="18"
        fill="none"
        stroke="var(--color-control-border)"
        strokeWidth="1.5"
      />
      <clipPath id="app-icon">
        <rect x="134" y="71" width="60" height="60" rx="14" />
      </clipPath>
      <image href={ICON} x="134" y="71" width="60" height="60" clipPath="url(#app-icon)" />
    </>
  );
}

function Notification() {
  return (
    <>
      <path d="M136 53h56" stroke="var(--color-tint)" strokeWidth="13" strokeLinecap="round" />
      <path d="M92 166v-20a12 12 0 0 1 12-12h120a12 12 0 0 1 12 12v20z" fill="var(--color-tint)" />
      <rect
        x="48"
        y="72"
        width="232"
        height="52"
        rx="15"
        fill="var(--color-surface)"
        stroke="var(--color-brand)"
        strokeWidth="2.5"
      />
      <clipPath id="news-icon">
        <rect x="60" y="82" width="32" height="32" rx="8" />
      </clipPath>
      <image href={ICON} x="60" y="82" width="32" height="32" clipPath="url(#news-icon)" />
      <path d="M106 91h66" stroke="var(--color-brand)" strokeWidth="6" strokeLinecap="round" />
      <path
        d="M106 106h128"
        stroke="var(--color-control-border)"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  );
}
