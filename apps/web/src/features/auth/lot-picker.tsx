import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import styles from './auth.module.css';
import type { Lot } from './hoa-api.ts';
import { LOTS_SHOWN, searchJoinLots } from './member-api.ts';

/** The name of the search box. Pressing Enter in it must not send the form around it. */
export const LOT_SEARCH = 'lotSearch';

interface LotPickerProps {
  readonly joinCode: string;
  readonly picked: Lot | null;
  readonly onPick: (lot: Lot) => void;
  readonly error: string | undefined;
}

/** Picks one lot from an HOA's list, which can be thousands long. */
export function LotPicker({ joinCode, picked, onPick, error }: LotPickerProps) {
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const lots = useQuery({
    queryKey: ['join', joinCode, 'lots', search],
    queryFn: ({ signal }) => searchJoinLots(joinCode, search, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <TextField
        label="Find your lot"
        name={LOT_SEARCH}
        type="search"
        autoComplete="off"
        placeholder="Lot number or phase"
        hint="Can’t find it? Ask your HOA Admin."
        onType={setTyped}
      />
      <Loaded query={lots}>
        {({ items, total }) => {
          // The picked lot stays in view while the person searches on.
          const shown =
            picked === null || items.some(({ id }) => id === picked.id)
              ? items
              : [picked, ...items];
          return (
            <>
              {shown.length === 0 ? null : (
                <RadioField
                  legend="Your lot"
                  name="lotId"
                  look="list"
                  choices={shown.map(({ id, name }) => ({ value: String(id), label: name }))}
                  picked={picked === null ? undefined : String(picked.id)}
                  onPick={(value) => {
                    const lot = shown.find(({ id }) => String(id) === value);
                    if (lot !== undefined) {
                      onPick(lot);
                    }
                  }}
                  error={error}
                />
              )}
              {total === 0 ? <p className={styles.helper}>No lot matches your search.</p> : null}
              {total > LOTS_SHOWN ? (
                <p className={styles.helper}>
                  Showing {items.length} of {total} lots. Type more to narrow them down.
                </p>
              ) : null}
            </>
          );
        }}
      </Loaded>
    </>
  );
}
