import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { fetchAuditTrail } from './audit-api.ts';
import { lineFor, sentenceFor } from './audit-text.ts';
import styles from './auth.module.css';

export function AuditTrailPage() {
  const [page, setPage] = useState(1);
  const trail = useQuery({
    queryKey: ['audit-trail', page],
    queryFn: ({ signal }) => fetchAuditTrail(page, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <DeskPage title="Audit trail" summary="Who did what in your HOA, and when">
      <Sheet title="Newest first">
        <Loaded query={trail}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>Nothing has happened yet.</p> : null}
              <Rows label="Audit trail">
                {items.map((entry) => (
                  <Row key={entry.id} title={sentenceFor(entry)} line={lineFor(entry)} />
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
              <p className={styles.helper}>Audit entries can’t be changed or deleted.</p>
            </>
          )}
        </Loaded>
      </Sheet>
    </DeskPage>
  );
}
