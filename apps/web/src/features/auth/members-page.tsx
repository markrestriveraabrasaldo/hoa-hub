import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import styles from './auth.module.css';
import { generalError } from './form.ts';
import { PAGE_SIZE } from './hoa-api.ts';
import { changeResidency, fetchMembers, RESIDENCY_NAMES } from './member-api.ts';

const MEMBERS_KEY = ['members'];

export function MembersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const members = useQuery({
    queryKey: [...MEMBERS_KEY, page],
    queryFn: ({ signal }) => fetchMembers(page, signal),
    placeholderData: keepPreviousData,
  });
  const change = useMutation({
    mutationFn: changeResidency,
    onSettled: () => queryClient.invalidateQueries({ queryKey: MEMBERS_KEY }),
  });
  const warning = generalError(change.error, []);

  return (
    <DeskPage title="Members" summary="The approved residents of your HOA, lot by lot">
      {warning === null ? null : <Warning>{warning}</Warning>}
      {change.isSuccess ? (
        <Confirmation>
          {change.variables.member.name} is now marked as {change.variables.residency}.
        </Confirmation>
      ) : null}
      <Sheet title="Residents">
        <Loaded query={members}>
          {({ items, total }) => (
            <>
              {total === 0 ? <p className={styles.intro}>No residents yet.</p> : null}
              <Rows label="Residents">
                {items.map((member) => {
                  const other = member.residency === 'owner' ? 'tenant' : 'owner';
                  return (
                    <Row
                      key={member.id}
                      title={member.name}
                      line={`${member.lotName} · ${RESIDENCY_NAMES[member.residency]}`}
                      end={
                        <Button
                          kind="secondary"
                          label={`Change ${member.name} to ${other}`}
                          busy={change.isPending}
                          onPress={() => {
                            change.mutate({ member, residency: other });
                          }}
                        >
                          Change to {other}
                        </Button>
                      }
                    />
                  );
                })}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </Sheet>
    </DeskPage>
  );
}
