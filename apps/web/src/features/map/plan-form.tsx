import { useMutation } from '@tanstack/react-query';
import { type ReactNode, useId, useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { CropPhoto } from '../../components/crop-photo.tsx';
import { FileField } from '../../components/file-field.tsx';
import { fieldError } from '../../lib/form.ts';
import type { DraftPlan } from './draft.ts';
import { addPicture, type PictureKind, type StoredPicture } from './map-editor-api.ts';
import styles from './map-editor.module.css';

interface PlanFormProps {
  readonly hoaId: number;
  readonly plan: DraftPlan | null;
  /** A plan was sent. Where it goes on the map is up to the editor. */
  readonly onAdded: (picture: StoredPicture) => void;
  readonly onChange: (plan: DraftPlan | null) => void;
}

/** The subdivision plan to trace over: add it, see through it, or take it off. */
export function PlanForm({ hoaId, plan, onAdded, onChange }: PlanFormProps) {
  const opacityId = useId();
  const [asking, setAsking] = useState(false);
  return (
    <Sheet title="Plan image">
      <p className={styles.text}>
        {plan === null
          ? 'Move the map to your subdivision first. The plan is put in the middle of what you see. If owner names are written on it, remove them before you add it.'
          : 'Drag the round handles to move and turn the plan, and its corners to resize it.'}
      </p>
      {plan === null ? null : (
        <label htmlFor={opacityId} className={styles.slider}>
          Plan opacity: {plan.opacityPercent}%
          <input
            id={opacityId}
            type="range"
            min={0}
            max={100}
            step={5}
            value={plan.opacityPercent}
            onChange={(event) => {
              onChange({ ...plan, opacityPercent: event.target.valueAsNumber });
            }}
          />
        </label>
      )}
      <PictureField
        hoaId={hoaId}
        kind="plan"
        label={plan === null ? 'Add your plan' : 'Replace the plan'}
        accept="image/jpeg,image/png,application/pdf"
        hint="JPG, PNG or PDF, up to 20 MB. Of a PDF, we use the first page."
        onAdded={onAdded}
      />
      {plan === null ? null : asking ? (
        <AskFirst
          question="Take the plan off the map? What you traced stays."
          yes="Take it off"
          no="Keep it"
          busy={false}
          onYes={() => {
            setAsking(false);
            onChange(null);
          }}
          onNo={() => {
            setAsking(false);
          }}
        />
      ) : (
        <Button
          kind="destructive"
          onPress={() => {
            setAsking(true);
          }}
        >
          Take off the plan
        </Button>
      )}
    </Sheet>
  );
}

/** Sends a picture as soon as it is picked, and a photo once it is cropped. When that fails, the map stays as it was and one can try again. */
export function PictureField({
  hoaId,
  kind,
  label,
  accept,
  hint,
  onAdded,
}: {
  readonly hoaId: number;
  readonly kind: PictureKind;
  readonly label: string;
  readonly accept: string;
  readonly hint: string;
  readonly onAdded: (picture: StoredPicture) => void;
}): ReactNode {
  const add = useMutation({
    mutationFn: (file: File) => addPicture(hoaId, kind, file),
    onSuccess: onAdded,
  });
  const { variables: file, isPending, error } = add;
  const [toCrop, setToCrop] = useState<File>();
  return (
    <>
      {toCrop === undefined ? null : (
        <CropPhoto
          file={toCrop}
          wideHint="Fits the sheet of the place."
          onClose={() => {
            setToCrop(undefined);
          }}
          onDone={(cropped) => {
            setToCrop(undefined);
            add.mutate(cropped);
          }}
        />
      )}
      <FileField
        label={isPending ? 'Sending…' : label}
        accept={accept}
        hint={hint}
        picked={isPending || error !== null ? file : undefined}
        onPick={(picked) => {
          if (picked === undefined || isPending) {
            return;
          }
          if (kind === 'photo') {
            setToCrop(picked);
          } else {
            add.mutate(picked);
          }
        }}
        error={error === null ? undefined : (fieldError(error, kind) ?? error.message)}
      />
      {error === null || file === undefined ? null : (
        <Button
          kind="secondary"
          onPress={() => {
            add.mutate(file);
          }}
        >
          Try again
        </Button>
      )}
    </>
  );
}
