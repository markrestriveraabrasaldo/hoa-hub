import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Note } from '../../components/slip.tsx';
import { type CameraProblem, watchForQrCode } from './qr-camera.ts';
import styles from './scan.module.css';

const PROBLEMS: Record<CameraProblem, string> = {
  blocked:
    'The camera is blocked. Allow it for this site in your browser’s settings, or type the backup code.',
  missing: 'The camera can’t be used on this device. Type the backup code.',
};

/** The camera, which reads one QR code and then stops. */
export function QrScanner({ onCode }: { readonly onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const pass = useEffectEvent((text: string) => {
    onCode(text);
  });

  useEffect(
    () =>
      video.current === null
        ? undefined
        : watchForQrCode(
            video.current,
            (text) => {
              pass(text);
            },
            setProblem,
          ),
    [],
  );

  return problem === null ? (
    <div className={styles.camera}>
      <video ref={video} muted playsInline aria-label="Camera" className={styles.video} />
      <svg aria-hidden="true" viewBox="0 0 200 200" className={styles.frame}>
        <path d="M3 45V3h42M155 3h42v42M197 155v42h-42M45 197H3v-42" />
      </svg>
      <p className={styles.aim}>Hold the QR code in the frame</p>
    </div>
  ) : (
    <Note>{PROBLEMS[problem]}</Note>
  );
}
