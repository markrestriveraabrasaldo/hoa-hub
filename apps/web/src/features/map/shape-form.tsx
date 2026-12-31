import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { ChoiceField } from '../../components/choice-field.tsx';
import { Sheet } from '../../components/desk.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { TextField } from '../../components/text-field.tsx';
import { type Change, type DraftLot, type DraftPlace, type DraftRoad, type Lot } from './draft.ts';
import styles from './map-editor.module.css';
import { PictureField } from './plan-form.tsx';
import { PLACE_NAMES, PLACE_TYPES } from './shapes.ts';
import { toOutline } from './split-block.ts';
import { usePictureLink } from './use-picture-link.ts';

const MAX_STREET = 100;
const MAX_NAME = 60;
const MAX_HOURS = 200;
const MAX_NOTE = 300;

interface ShapeFormProps {
  readonly hoaId: number;
  /** The shape that is open on the map. */
  readonly shape: Exclude<Change, { kind: 'plan' | 'removed' }>;
  readonly notOnMap: readonly Lot[];
  readonly onChange: (change: Change) => void;
  /** A photo of the place with this key was sent. */
  readonly onPhotoAdded: (key: string, fileKey: string) => void;
  /** For a pin that gets its real shape. */
  readonly onTraceShape: () => void;
  /** For a lot with a shape, to put the same shape beside it. */
  readonly onCopy: () => void;
}

/** What is known about the open shape. Each change is on the draft at once. Give it the shape's key. */
export function ShapeForm({
  hoaId,
  shape,
  notOnMap,
  onChange,
  onPhotoAdded,
  onTraceShape,
  onCopy,
}: ShapeFormProps) {
  const { kind, item } = shape;
  return (
    <Sheet title={`Selected ${kind}`}>
      {kind === 'lot' ? (
        <LotFields
          lot={item}
          notOnMap={notOnMap}
          onChange={onChange}
          onTraceShape={onTraceShape}
          onCopy={onCopy}
        />
      ) : null}
      {kind === 'place' ? (
        <PlaceFields hoaId={hoaId} place={item} onChange={onChange} onPhotoAdded={onPhotoAdded} />
      ) : null}
      {kind === 'road' ? <RoadFields road={item} onChange={onChange} /> : null}
      <TakeOff
        what={
          kind === 'lot'
            ? (item.lotName ?? 'this shape')
            : kind === 'place'
              ? item.name.trim() || 'this place'
              : item.name?.trim() || 'this road'
        }
        onYes={() => {
          onChange({ kind: 'removed', item: { key: item.key } });
        }}
      />
    </Sheet>
  );
}

function LotFields({
  lot,
  notOnMap,
  onChange,
  onTraceShape,
  onCopy,
}: {
  readonly lot: DraftLot;
  readonly notOnMap: readonly Lot[];
} & Pick<ShapeFormProps, 'onChange' | 'onTraceShape' | 'onCopy'>) {
  const own = lot.lotId === null ? [] : [{ id: lot.lotId, name: lot.lotName ?? '' }];
  const choices = [...own, ...notOnMap];
  const wasRemoved = lot.lotId === null && lot.lotName !== null;
  return (
    <>
      <ChoiceField
        // Drawn again when the lot is let go somewhere else, such as by a reload.
        key={lot.lotId}
        label="Lot"
        name="lotId"
        choices={[
          { value: '', label: 'Pick a lot' },
          ...choices.map(({ id, name }) => ({ value: String(id), label: name })),
        ]}
        initial={lot.lotId === null ? '' : String(lot.lotId)}
        onPick={(value) => {
          const picked = choices.find(({ id }) => String(id) === value);
          onChange({
            kind: 'lot',
            item: { ...lot, lotId: picked?.id ?? null, lotName: picked?.name ?? null },
          });
        }}
        error={
          wasRemoved
            ? `${lot.lotName ?? 'This lot'} was removed from your lot list, so it will be left off the map when you publish.`
            : undefined
        }
      />
      <TextField
        label="Street name (optional)"
        name="street"
        type="text"
        autoComplete="off"
        maxLength={MAX_STREET}
        defaultValue={lot.street ?? ''}
        onType={(street) => {
          onChange({ kind: 'lot', item: { ...lot, street: street === '' ? null : street } });
        }}
      />
      {lot.shape.type === 'Point' ? (
        <Button kind="secondary" onPress={onTraceShape}>
          Trace its shape
        </Button>
      ) : toOutline(lot.shape) === undefined ? (
        <p className={styles.text}>Only a lot with 4 corners can be copied.</p>
      ) : (
        <Button kind="secondary" onPress={onCopy}>
          Copy this lot
        </Button>
      )}
    </>
  );
}

function RoadFields({
  road,
  onChange,
}: { readonly road: DraftRoad } & Pick<ShapeFormProps, 'onChange'>) {
  return (
    <TextField
      label="Street name (optional)"
      name="roadName"
      type="text"
      autoComplete="off"
      maxLength={MAX_STREET}
      defaultValue={road.name ?? ''}
      onType={(name) => {
        onChange({ kind: 'road', item: { ...road, name: name === '' ? null : name } });
      }}
    />
  );
}

function PlaceFields({
  hoaId,
  place,
  onChange,
  onPhotoAdded,
}: {
  readonly place: DraftPlace;
} & Pick<ShapeFormProps, 'hoaId' | 'onChange' | 'onPhotoAdded'>) {
  const change = (changed: Partial<DraftPlace>) => {
    onChange({ kind: 'place', item: { ...place, ...changed } });
  };
  return (
    <>
      <ChoiceField
        label="Type"
        name="type"
        choices={PLACE_TYPES.map((type) => ({ value: type, label: PLACE_NAMES[type] }))}
        initial={place.type}
        onPick={(value) => {
          const type = PLACE_TYPES.find((known) => known === value) ?? 'other';
          change({ type, isMainGate: place.isMainGate && type === 'gate' });
        }}
      />
      {place.type === 'gate' ? (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={place.isMainGate}
            onChange={(event) => {
              change({ isMainGate: event.target.checked });
            }}
          />
          Main gate
        </label>
      ) : null}
      <TextField
        label="Name"
        name="name"
        type="text"
        autoComplete="off"
        maxLength={MAX_NAME}
        defaultValue={place.name}
        onType={(name) => {
          change({ name });
        }}
        error={place.name.trim() === '' ? 'Give this place a name.' : undefined}
      />
      <TextField
        label="Opening hours (optional)"
        name="openingHours"
        type="text"
        autoComplete="off"
        maxLength={MAX_HOURS}
        placeholder="Daily, 6 AM to 10 PM"
        defaultValue={place.openingHours ?? ''}
        onType={(openingHours) => {
          change({ openingHours: openingHours === '' ? null : openingHours });
        }}
      />
      <TextArea
        label="Note (optional)"
        name="note"
        maxLength={MAX_NOTE}
        defaultValue={place.note ?? ''}
        onType={(note) => {
          change({ note: note === '' ? null : note });
        }}
      />
      {place.photoKey === null ? null : (
        <Photo
          // A new photo is a new picture to load.
          key={place.photoKey}
          hoaId={hoaId}
          fileKey={place.photoKey}
          onTakeOff={() => {
            change({ photoKey: null });
          }}
        />
      )}
      <PictureField
        hoaId={hoaId}
        kind="photo"
        label={place.photoKey === null ? 'Add a photo (optional)' : 'Replace the photo'}
        accept="image/jpeg,image/png"
        hint="JPG or PNG, up to 5 MB"
        onAdded={({ fileKey }) => {
          onPhotoAdded(place.key, fileKey);
        }}
      />
    </>
  );
}

function Photo({
  hoaId,
  fileKey,
  onTakeOff,
}: {
  readonly hoaId: number;
  readonly fileKey: string;
  readonly onTakeOff: () => void;
}) {
  const { url, isMissing } = usePictureLink(hoaId, fileKey);
  return (
    <>
      {isMissing ? <p className={styles.text}>The photo could not be shown.</p> : null}
      {url === undefined ? null : (
        <img src={url} alt="How this place looks" className={styles.photo} />
      )}
      <Button kind="secondary" onPress={onTakeOff}>
        Take off the photo
      </Button>
    </>
  );
}

function TakeOff({ what, onYes }: { readonly what: string; readonly onYes: () => void }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <AskFirst
      question={`Take ${what} off the map?`}
      yes="Take it off"
      no="Keep it"
      busy={false}
      onYes={onYes}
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
      Take off the map
    </Button>
  );
}
