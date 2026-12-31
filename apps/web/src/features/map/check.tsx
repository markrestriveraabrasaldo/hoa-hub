import styles from './map-editor.module.css';

interface CheckProps {
  readonly label: string;
  readonly isOn: boolean;
  readonly onSwitch: (isOn: boolean) => void;
}

/** A tick in a form of the editor. */
export function Check({ label, isOn, onSwitch }: CheckProps) {
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={isOn}
        onChange={(event) => {
          onSwitch(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}
