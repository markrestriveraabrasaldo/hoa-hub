import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import type { Draft } from './draft.ts';
import type { DraftSession } from './draft-session.ts';
import {
  fetchVersions,
  type MapVersion,
  type PublishResult,
  publishDraft,
  restoreVersion,
} from './map-editor-api.ts';
import { nameOf } from './map-problems.ts';

const DATE = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/** What members see from now on, and which earlier version it is, if it is one. */
export interface Published {
  readonly number: number;
  readonly from?: number;
}

interface PublishingProps {
  readonly hoaId: number;
  readonly session: DraftSession;
  readonly onPublished: (published: Published) => void;
}

const NOT_SAVED =
  'Your last changes are not saved yet, so nothing was published. Check your connection and try again.';

interface Answer {
  /** The draft this answer is about. */
  readonly asked: Draft;
  readonly result: PublishResult;
}

/** The button that makes the draft the map members see, and what is in the way when it cannot. */
export function PublishButton({
  hoaId,
  session,
  draft,
  asSupport,
  onPublished,
}: PublishingProps & { readonly draft: Draft; readonly asSupport: boolean }) {
  const publish = useMutation({
    mutationFn: async (isFarConfirmed: boolean): Promise<Answer> => {
      const revision = await savedRevision(session);
      const asked = session.getView().draft;
      return { asked, result: await publishDraft(hoaId, revision, isFarConfirmed) };
    },
    onSuccess: ({ result }) => {
      if (result.published !== null) {
        onPublished({ number: result.published });
      }
    },
  });
  const { data, error, isPending } = publish;
  // What was wrong may be fixed as soon as something changed.
  const refused = data?.asked === draft && data.result.published === null ? data.result : undefined;

  if (refused?.problems.length === 0) {
    return (
      <AskFirst
        question={`More than 2 km from the rest of the map: ${refused.farAway
          .map((key) => nameOf(key, draft))
          .join(', ')}. Publish anyway?`}
        yes="Publish anyway"
        no="Look at the map again"
        busy={isPending}
        onYes={() => {
          publish.mutate(true);
        }}
        onNo={publish.reset}
      />
    );
  }
  return (
    <>
      <Button
        busy={isPending}
        onPress={() => {
          publish.mutate(false);
        }}
      >
        Publish {asSupport ? <span data-rest="">as support</span> : null}
      </Button>
      {error === null ? null : <Warning>{error.message}</Warning>}
      {refused === undefined ? null : (
        <Warning>
          Nothing was published.{' '}
          {refused.problems.length === 1
            ? 'One thing has to be fixed first.'
            : `${String(refused.problems.length)} things have to be fixed first.`}{' '}
          Look for red on the map and in the lists.
        </Warning>
      )}
    </>
  );
}

/** Publishing goes by what the backend has, so everything is saved first. */
async function savedRevision(session: DraftSession): Promise<string> {
  const revision = await session.finishSaving();
  if (revision === undefined) {
    throw new Error(NOT_SAVED);
  }
  return revision;
}

/** Every version that was published. An earlier one can be published again. */
export function Versions({ hoaId, session, onPublished }: PublishingProps) {
  const [page, setPage] = useState(1);
  const [asked, setAsked] = useState<number>();
  const versions = useQuery({
    queryKey: ['map', 'versions', hoaId, page],
    queryFn: ({ signal }) => fetchVersions(hoaId, page, signal),
  });
  const restore = useMutation({
    mutationFn: async (number: number) => {
      return restoreVersion(hoaId, number, await savedRevision(session));
    },
    onSuccess: (number, from) => {
      onPublished({ number, from });
    },
  });
  return (
    <Sheet title="Versions">
      <Loaded query={versions}>
        {({ items, total }) =>
          total === 0 ? (
            <p>Nothing is published yet.</p>
          ) : (
            <>
              <Rows label="Versions">
                {items.map((version) => (
                  <Row
                    key={version.number}
                    title={`Version ${String(version.number)}`}
                    line={lineOf(version)}
                  >
                    {version.isCurrent ? null : asked === version.number ? (
                      <AskFirst
                        question={`Publish version ${String(version.number)} again? Members see it right away. What you changed on the draft since the last publish is thrown away.`}
                        yes="Publish it again"
                        busy={restore.isPending}
                        onYes={() => {
                          restore.mutate(version.number);
                        }}
                        onNo={() => {
                          setAsked(undefined);
                          restore.reset();
                        }}
                      />
                    ) : (
                      <Button
                        kind="secondary"
                        label={`Restore version ${String(version.number)}`}
                        onPress={() => {
                          setAsked(version.number);
                        }}
                      >
                        Restore
                      </Button>
                    )}
                  </Row>
                ))}
              </Rows>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )
        }
      </Loaded>
      {restore.error === null ? null : <Warning>{restore.error.message}</Warning>}
    </Sheet>
  );
}

/** `Dec 9, 2026 by Ana Cruz · Edited by hoa-hub support · Members see this one`. */
function lineOf({ publishedAt, publishedBy, editedBySupport, isCurrent }: MapVersion): string {
  return [
    `${DATE.format(publishedAt)}${publishedBy === null ? '' : ` by ${publishedBy}`}`,
    editedBySupport ? 'Edited by hoa-hub support' : null,
    isCurrent ? 'Members see this one' : null,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}
