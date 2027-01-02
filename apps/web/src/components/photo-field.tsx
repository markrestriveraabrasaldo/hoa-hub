import { useRef, useState } from 'react';
import { CropPhoto } from './crop-photo.tsx';
import { FileField, type FileFieldProps } from './file-field.tsx';
import { LocalPicture } from './local-picture.tsx';
import styles from './photo-field.module.css';
import { PhotoScreen } from './photo-screen.tsx';
import { TabIcon } from './tab-icon.tsx';

const KB = 1024;

function sizeOf({ size }: File): string {
  return size < KB * KB
    ? `${String(Math.max(1, Math.round(size / KB)))} KB`
    : `${(size / KB / KB).toFixed(1)} MB`;
}

/**
 * A `FileField` that shows what was picked before it is sent, so that a wrong
 * picture is noticed in time. Only for a form that sends the file later.
 */
export function PhotoField({
  cropHint,
  ...field
}: FileFieldProps & {
  /** Lets the picture be cropped. It says where the wide shape is at home. */
  readonly cropHint?: string;
}) {
  const { accept, picked, onPick, error } = field;
  /** Cropping again starts from all of the picture. */
  const [original, setOriginal] = useState<File>();
  const [isCropping, setIsCropping] = useState(false);
  const [broken, setBroken] = useState<File>();
  const whole = useRef<HTMLElement>(null);
  const pick = (file: File | undefined): void => {
    setOriginal(file);
    onPick(file);
    // What was pressed is not there any more.
    whole.current?.focus({ preventScroll: true });
  };
  const isPicture = picked?.type.startsWith('image/') === true;
  const canShow = isPicture && broken !== picked;
  const canCrop = cropHint !== undefined && canShow && original !== undefined;

  return (
    <section
      ref={whole}
      aria-label={picked === undefined ? undefined : 'What you chose'}
      tabIndex={-1}
      className={styles.whole}
    >
      {picked === undefined ? (
        <FileField {...field} onPick={pick} />
      ) : (
        <>
          <div className={styles.chosen}>
            <div className={styles.tray}>
              {canShow ? (
                <Print
                  file={picked}
                  onBroken={() => {
                    setBroken(picked);
                  }}
                />
              ) : (
                <Paper says={isPicture ? '?' : 'PDF'} />
              )}
            </div>
            <p className={styles.name}>
              <b>{picked.name}</b>
              <span>
                {isPicture && !canShow ? 'This picture can’t be shown here. ' : ''}
                {sizeOf(picked)}, not sent yet
              </span>
            </p>
            <div className={`${styles.row} ${canCrop ? styles.three : ''}`}>
              {canCrop ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsCropping(true);
                  }}
                >
                  <TabIcon name="crop" />
                  Crop
                </button>
              ) : null}
              <label>
                <TabIcon name="change" />
                Change
                <input
                  type="file"
                  accept={accept}
                  onChange={({ target }) => {
                    const file = target.files?.[0];
                    // Closing the list of files without one keeps what is there.
                    if (file !== undefined) {
                      pick(file);
                    }
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  pick(undefined);
                }}
              >
                <TabIcon name="trash" />
                Remove
              </button>
            </div>
          </div>
          {error === undefined ? null : (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
        </>
      )}
      {isCropping && canCrop ? (
        <CropPhoto
          file={original}
          wideHint={cropHint}
          onClose={() => {
            setIsCropping(false);
          }}
          onDone={(file) => {
            setIsCropping(false);
            onPick(file);
          }}
        />
      ) : null}
    </section>
  );
}

/** The picture as a print on the table. Pressing it shows it large. */
function Print({ file, onBroken }: { readonly file: File; readonly onBroken: () => void }) {
  const [isLarge, setIsLarge] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="See it larger"
        className={styles.print}
        onClick={() => {
          setIsLarge(true);
        }}
      >
        <LocalPicture file={file} alt="The one you chose" onError={onBroken} />
        <span className={styles.larger}>
          <TabIcon name="larger" />
        </span>
      </button>
      {isLarge ? (
        <PhotoScreen
          title={file.name}
          close="Close"
          onClose={() => {
            setIsLarge(false);
          }}
        >
          <div className={styles.large}>
            <LocalPicture file={file} alt="The one you chose, large" />
          </div>
        </PhotoScreen>
      ) : null}
    </>
  );
}

function Paper({ says }: { readonly says: string }) {
  return (
    <span aria-hidden="true" className={styles.paper}>
      <i />
      <i />
      <i />
      <b>{says}</b>
    </span>
  );
}
