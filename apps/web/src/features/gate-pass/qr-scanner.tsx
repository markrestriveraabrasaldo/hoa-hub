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
      <span className={styles.frame} />
      <p className={styles.aim}>Point at the visitor’s QR code</p>
    </div>
  ) : (
    <Note>{PROBLEMS[problem]}</Note>
  );
}
