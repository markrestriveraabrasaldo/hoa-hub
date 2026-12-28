import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Row, Rows } from '../../components/rows.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useSettled } from '../../hooks/use-settled.ts';
import { fetchLotChoices } from './passes-api.ts';
import styles from './passes.module.css';

/** Finds a lot, to see its passes, make one for it or raise its limit. */
export function LotsSheet() {
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const lots = useQuery({
    queryKey: ['lots', 'for-passes', search],
    queryFn: ({ signal }) => fetchLotChoices(search, signal),
    enabled: search !== '',
    placeholderData: keepPreviousData,
  });

  return (
    <Sheet title="Passes of a lot">
      <TextField
        label="Search lots"
        name="search"
        type="search"
        autoComplete="off"
        placeholder="Lot number or phase"
        hint="See its passes, create one or raise its limit"
        onType={setTyped}
      />
      {search === '' ? null : (
        <Loaded query={lots}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>No lot matches your search.</p> : null}
              <Rows label="Lots">
                {items.map(({ id, name }) => (
                  <Row
                    key={id}
                    title={name}
                    end={
                      <Link
                        to={`/gate-passes/lots/${String(id)}`}
                        aria-label={`Passes of ${name}`}
                        className={styles.link}
                      >
                        Passes
                      </Link>
                    }
                  />
                ))}
              </Rows>
              {total > items.length ? (
                <p className={styles.helper}>Type more to find the lot you need.</p>
              ) : null}
            </>
          )}
        </Loaded>
      )}
    </Sheet>
  );
}
