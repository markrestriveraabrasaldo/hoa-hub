import { GateDrawing } from '../../components/gate-drawing.tsx';
import styles from './welcome.module.css';

/** The top of the sign-in page: the gate of the opening screen, which stands open for whoever comes home. */
export function Welcome() {
  return (
    <header className={styles.welcome}>
      <h1 className={styles.title}>
        Welcome home <small>Sign in to your village</small>
      </h1>
      <GateDrawing />
    </header>
  );
}
