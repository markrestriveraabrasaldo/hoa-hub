import { useRef, useState } from 'react';
import { smallerPhoto } from '../lib/smaller-photo.ts';
import { CropPhoto } from './crop-photo.tsx';
import { FileField, type FileFieldProps } from './file-field.tsx';
import { LocalPicture } from './local-picture.tsx';
import styles from './photo-field.module.css';
import { PhotoPrint, Tray } from './photo-print.tsx';
import { TabIcon } from './tab-icon.tsx';

const KB = 1024;

function sizeOf(size: number): string {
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
  makesSmaller = false,
  ...field
}: FileFieldProps & {
  /** Lets the picture be cropped. It says where the wide shape is at home. */
  readonly cropHint?: string;
  /** A large photo is made smaller on this device, and its size from before is shown. */
  readonly makesSmaller?: boolean;
}) {
  const { accept, picked, onPick, error } = field;
  /** Cropping again starts from all of the picture. */
  const [original, setOriginal] = useState<File>();
  const [isCropping, setIsCropping] = useState(false);
  const [broken, setBroken] = useState<File>();
  const [sizeBefore, setSizeBefore] = useState<number>();
  const latest = useRef<File>(undefined);
  const whole = useRef<HTMLElement>(null);
  const makeSmaller = async (file: File): Promise<void> => {
    const smaller = await smallerPhoto(file);
    // Not when another one was picked, or this one removed, in the meantime.
    if (smaller !== file && latest.current === file) {
      setSizeBefore(file.size);
      onPick(smaller);
    }
  };
  const pick = (file: File | undefined): void => {
    latest.current = file;
    setOriginal(file);
    setSizeBefore(undefined);
    onPick(file);
    if (makesSmaller && file !== undefined) {
      void makeSmaller(file);
    }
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
            <Tray>
              {canShow ? (
                <PhotoPrint
                  title={picked.name}
                  picture={
                    <LocalPicture
                      file={picked}
                      alt="The one you chose"
                      onError={() => {
                        setBroken(picked);
                      }}
                    />
                  }
                  large={
                    <div className={styles.large}>
                      <LocalPicture file={picked} alt="The one you chose, large" />
                    </div>
                  }
                />
              ) : (
                <Paper says={isPicture ? '?' : 'PDF'} />
              )}
            </Tray>
            <p className={styles.name}>
              <b>{picked.name}</b>
              <span>
                {isPicture && !canShow ? 'This picture can’t be shown here. ' : ''}
                {sizeOf(picked.size)}, not sent yet
              </span>
              {sizeBefore === undefined ? null : (
                <span>Made smaller for you. It was {sizeOf(sizeBefore)}.</span>
              )}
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
