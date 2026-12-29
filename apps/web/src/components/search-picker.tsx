import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Loaded } from './loaded.tsx';
import { RadioField } from './radio-field.tsx';
import { Warning } from './slip.tsx';
import { TextField } from './text-field.tsx';
import { useSettled } from '../hooks/use-settled.ts';
import styles from './search-picker.module.css';

const SEARCH_FIELD = 'pickerSearch';

/** How many choices are offered at a time. Typing narrows them down. */
export const CHOICES_SHOWN = 6;

/** True while someone types in the search box. Pressing Enter there must not send the form around it. */
export function isSearching(): boolean {
  const focused = document.activeElement;
  return focused instanceof HTMLInputElement && focused.name === SEARCH_FIELD;
}

interface Choice {
  readonly id: number;
  readonly name: string;
}

interface SearchPickerProps<T extends Choice> {
  /** The label of the search box, such as `Find your lot`. */
  readonly searchLabel: string;
  readonly placeholder: string;
  readonly hint: string;
  /** The heading of the choices, such as `Your lot`. */
  readonly legend: string;
  /** The field name the backend knows the choice by. */
  readonly name: string;
  /** One and many of what is picked, such as `lot` and `lots`. */
  readonly nouns: readonly [one: string, many: string];
  readonly queryKey: readonly string[];
  readonly find: (
    search: string,
    signal: AbortSignal,
  ) => Promise<{ readonly items: readonly T[]; readonly total: number }>;
  /** What to call a choice. Left out, it is the name. */
  readonly labelOf?: (choice: T) => string;
  /** What to do when there is nothing to pick at all. Left out, it only says so. */
  readonly whenNone?: ReactNode;
  readonly picked: T | null;
  readonly onPick: (choice: T) => void;
  readonly error: string | undefined;
}

/** Picks one from a list that can be thousands long. */
export function SearchPicker<T extends Choice>({
  searchLabel,
  placeholder,
  hint,
  legend,
  name,
  nouns: [one, many],
  queryKey,
  find,
  labelOf = nameOf,
  whenNone,
  picked,
  onPick,
  error,
}: SearchPickerProps<T>) {
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const found = useQuery({
    queryKey: [...queryKey, search],
    queryFn: ({ signal }) => find(search, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <TextField
        label={searchLabel}
        name={SEARCH_FIELD}
        type="search"
        autoComplete="off"
        placeholder={placeholder}
        hint={hint}
        onType={setTyped}
      />
      <Loaded query={found}>
        {({ items, total }) => {
          // The picked one stays in view while the person searches on.
          const shown =
            picked === null || items.some(({ id }) => id === picked.id)
              ? items
              : [picked, ...items];
          return (
            <>
              {shown.length === 0 ? null : (
                <RadioField
                  legend={legend}
                  name={name}
                  look="list"
                  choices={shown.map((choice) => ({
                    value: String(choice.id),
                    label: labelOf(choice),
                  }))}
                  picked={picked === null ? undefined : String(picked.id)}
                  onPick={(value) => {
                    const choice = shown.find(({ id }) => String(id) === value);
                    if (choice !== undefined) {
                      onPick(choice);
                    }
                  }}
                  error={error}
                />
              )}
              {total === 0 && search === '' && whenNone !== undefined ? whenNone : null}
              {total === 0 && (search !== '' || whenNone === undefined) ? (
                <p className={styles.helper}>
                  {search === ''
                    ? `There is no ${one} to pick yet.`
                    : `No ${one} matches your search.`}
                </p>
              ) : null}
              {/* With no choices to put it beside, it still has to be seen. */}
              {shown.length === 0 && error !== undefined ? <Warning>{error}</Warning> : null}
              {total > items.length ? (
                <p className={styles.helper}>
                  Showing {items.length} of {total} {many}. Type more to narrow them down.
                </p>
              ) : null}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

function nameOf({ name }: Choice): string {
  return name;
}
