import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Sheet } from '../../components/desk.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Row, RowButton, Rows } from '../../components/rows.tsx';
import { TextField } from '../../components/text-field.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { useSettled } from '../../hooks/use-settled.ts';
import { LotPasses } from './lot-passes-page.tsx';
import { fetchLotChoices } from './passes-api.ts';
import styles from './passes.module.css';

interface LotChoice {
  readonly id: number;
  readonly name: string;
}

/** Finds a lot. Pressing one shows its active passes, makes one for it or raises its limit. */
export function LotsWithPasses() {
  const opened = useOpened<LotChoice>();
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const lots = useQuery({
    queryKey: ['lots', 'for-passes', search],
    queryFn: ({ signal }) => fetchLotChoices(search, signal),
    enabled: search !== '',
    placeholderData: keepPreviousData,
  });

  return (
    <WithDrawer
      beside={
        opened.item === null ? (
          <DrawerHint>Press a lot to see its passes.</DrawerHint>
        ) : (
          <Drawer label={opened.item.name} onClose={opened.close}>
            <LotPasses key={opened.item.id} lot={opened.item} />
          </Drawer>
        )
      }
    >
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
                  {items.map((lot) => (
                    <Row
                      key={lot.id}
                      title={lot.name}
                      isPicked={lot.id === opened.item?.id}
                      end={
                        <RowButton
                          label={`Passes of ${lot.name}`}
                          isOpen={lot.id === opened.item?.id}
                          onPress={(button) => {
                            opened.show(lot, button);
                          }}
                        />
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
    </WithDrawer>
  );
}
