import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows, Stamp } from '../../components/rows.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { fetchHoas } from './hoa-api.ts';

export function HoasPage() {
  const [page, setPage] = useState(1);
  const hoas = useQuery({
    queryKey: ['hoas', 'list', page],
    queryFn: ({ signal }) => fetchHoas(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <DeskPage
      title="HOAs"
      summary="Every HOA on HOA Hub"
      action={
        <Link to="/hoas/new" className={styles.buttonLink}>
          Create HOA
        </Link>
      }
    >
      <Sheet title="HOA">
        <Loaded query={hoas}>
          {({ items, total }) => (
            <>
              {total === 0 ? (
                <>
                  <p className={styles.intro}>
                    There are no HOAs yet. An HOA looks after a village or a phase, so set that up
                    first. Then create the HOA.
                  </p>
                  <Link to="/estates" className={styles.link}>
                    Set up estates, villages and phases
                  </Link>
                </>
              ) : null}
              <Rows label="HOAs">
                {items.map((hoa) => (
                  <Row
                    key={hoa.id}
                    title={hoa.name}
                    line={adminsOf(hoa.adminCount)}
                    end={
                      <>
                        {hoa.adminCount === 0 ? <Stamp kind="waiting">Waiting</Stamp> : null}
                        <Link
                          to={`/hoas/${String(hoa.id)}`}
                          aria-label={`Open ${hoa.name}`}
                          className={styles.link}
                        >
                          Open
                        </Link>
                      </>
                    }
                  />
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </Sheet>
    </DeskPage>
  );
}

export function adminsOf(count: number): string {
  if (count === 0) {
    return 'No HOA Admin yet';
  }
  return count === 1 ? '1 HOA Admin' : `${String(count)} HOA Admins`;
}
