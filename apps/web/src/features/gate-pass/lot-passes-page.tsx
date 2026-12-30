import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { Button, ButtonLink } from '../../components/button.tsx';
import { DeskPage, Sheet, Sheets } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, RowLink, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import { timesText } from './pass-times.ts';
import { lastVisitText, peopleText, typeName, visitedStatusOf } from './pass-words.ts';
import { changePassLimit, fetchLotPasses, type PassGroup } from './passes-api.ts';
import styles from './passes.module.css';

const WORDS = {
  active: { title: 'Active passes', empty: 'No active passes for this lot.' },
  history: { title: 'History', empty: 'Passes that ended or were cancelled show here.' },
};

function useLotPasses(lotId: string, group: PassGroup, page: number) {
  return useQuery({
    queryKey: ['passes', 'lot', lotId, group, page],
    queryFn: ({ signal }) => fetchLotPasses(lotId, group, page, signal),
    placeholderData: keepPreviousData,
  });
}

/** The passes for one lot, for an HOA Admin, and how many its members can have. */
export function LotPassesPage() {
  const { id = '' } = useParams();
  const active = useLotPasses(id, 'active', 1);
  return (
    <DeskPage
      title={active.data?.lot.name ?? 'Gate passes'}
      summary="Gate passes for visitors to this lot"
      back={{ to: '/gate-passes/lots', name: 'the lots' }}
    >
      <Loaded query={active}>
        {({ lot, activeLimit }) => (
          <Sheets>
            <div className={styles.form}>
              <PassSheet lotId={id} group="active" />
              <PassSheet lotId={id} group="history" />
            </div>
            <Sheet title="Active pass limit">
              <LimitForm lotId={lot.id} limit={activeLimit} />
            </Sheet>
          </Sheets>
        )}
      </Loaded>
    </DeskPage>
  );
}

/** The same for the drawer: the active passes, and the limit once it is asked for. */
export function LotPasses({
  lot,
}: {
  readonly lot: { readonly id: number; readonly name: string };
}) {
  const id = String(lot.id);
  const [isRaising, setIsRaising] = useState(false);
  const active = useLotPasses(id, 'active', 1);
  return (
    <>
      <h2 className={styles.opened}>{lot.name}</h2>
      <PassSheet lotId={id} group="active" />
      {isRaising ? (
        <Loaded query={active}>
          {({ activeLimit }) => (
            <Sheet title="Active pass limit">
              <LimitForm lotId={lot.id} limit={activeLimit} />
            </Sheet>
          )}
        </Loaded>
      ) : (
        <Button
          kind="secondary"
          onPress={() => {
            setIsRaising(true);
          }}
        >
          Raise the limit
        </Button>
      )}
      <ButtonLink kind="secondary" to={`/gate-passes/lots/${id}`}>
        History of this lot
      </ButtonLink>
    </>
  );
}

function PassSheet({ lotId, group }: { readonly lotId: string; readonly group: PassGroup }) {
  const [page, setPage] = useState(1);
  const passes = useLotPasses(lotId, group, page);
  const { title, empty } = WORDS[group];
  return (
    <Sheet title={title}>
      <Loaded query={passes}>
        {({ items, total, timeZone }) => (
          <>
            {total === 0 ? <p className={styles.intro}>{empty}</p> : null}
            <Rows label={title}>
              {items.map((pass) => {
                const { look, word } = visitedStatusOf(pass);
                const visited = lastVisitText(pass, timeZone);
                return (
                  <Row
                    key={pass.id}
                    title={pass.visitorName}
                    line={[
                      typeName(pass),
                      timesText({ ...pass, timeZone }),
                      ...(pass.type === 'staff' ? [] : [peopleText(pass)]),
                      `by ${pass.createdBy ?? 'a former resident'}`,
                    ].join(' · ')}
                    {...(visited === null
                      ? {}
                      : { children: <p className={styles.helper}>{visited}</p> })}
                    end={
                      <>
                        <Stamp kind={look}>{word}</Stamp>
                        <RowLink
                          to={`/gate-passes/${String(pass.id)}`}
                          label={`Open the pass of ${pass.visitorName}`}
                        />
                      </>
                    }
                  />
                );
              })}
            </Rows>
            {group === 'active' ? (
              <ButtonLink to={`/gate-passes/lots/${lotId}/new`}>New pass</ButtonLink>
            ) : null}
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )}
      </Loaded>
    </Sheet>
  );
}

function LimitForm({ lotId, limit }: { readonly lotId: number; readonly limit: number }) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (activePasses: number) => changePassLimit(lotId, activePasses),
    onSuccess: () =>
      Promise.all(
        [['passes', 'lot'], ['audit-trail']].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
  const warning = generalError(save.error, ['activePasses']);
  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // An empty field is 0, which is too low.
        save.mutate(Number(textOf(new FormData(event.currentTarget), 'activePasses')));
      }}
    >
      <TextField
        label="Active passes for each member"
        name="activePasses"
        type="count"
        autoComplete="off"
        defaultValue={String(limit)}
        hint="20 is the usual limit. Raise it for a party, for example."
        error={fieldError(save.error, 'activePasses')}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
      {save.isSuccess ? <Confirmation>Saved.</Confirmation> : null}
      <Button busy={save.isPending}>Save</Button>
    </form>
  );
}
