import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../../components/button.tsx';
import type { BackTo } from '../../components/back-link.tsx';
import { DeskPage, FullPage, Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import {
  type Change,
  type Draft,
  type DraftLot,
  fitChanges,
  type Lot,
  lotsNotOnMap,
  PLAN_KEY,
  toMapLots,
} from './draft.ts';
import { BlockForm } from './block-form.tsx';
import { CopyForm } from './copy-form.tsx';
import { copySpots, type CopySpot, lotAfter } from './copy-lot.ts';
import { DraftSession, type SaveState } from './draft-session.ts';
import type { ClearPart, PlanView, Tool } from './editor-canvas.ts';
import { EditorMap } from './editor-map.tsx';
import { keepChanges, keptChanges } from './kept-changes.ts';
import {
  checkDraft,
  lotsOfBlock,
  type MapProblem,
  type OpenedEditor,
  openEditor,
  type StoredPicture,
} from './map-editor-api.ts';
import { LotsProgress } from './lots-progress.tsx';
import styles from './map-editor.module.css';
import { markedKeys, sentenceOf, stillThere } from './map-problems.ts';
import { NotOnMap } from './not-on-map.tsx';
import type { HoaShapes, Shape } from './map-style.ts';
import { PlanForm } from './plan-form.tsx';
import { type Area, placeInView } from './plan-placement.ts';
import { PublishButton, type Published, Versions } from './publishing.tsx';
import { ShapeForm } from './shape-form.tsx';
import {
  type Block,
  type BlockLot,
  type BlockLotName,
  firstNumbering,
  splitBlock,
  toOutline,
  toPreview,
} from './split-block.ts';
import { ToolGuide, TOOLS } from './tool-guide.tsx';
import { usePictureLink } from './use-picture-link.ts';

const DATE = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
/** How much a new plan covers the streets, so that both can be seen. */
const NEW_PLAN_OPACITY = 60;

const NO_SPOTS: readonly CopySpot[] = [];
const NONE_MARKED: ReadonlySet<string> = new Set();

/** How a block is split until the admin says otherwise. */
const NEW_BLOCK = {
  rows: '2',
  lotsInRow: '10',
  areaId: null,
  isTurned: false,
  order: 'rows',
  isSwapped: false,
} as const;

/** Lot 2 before Lot 14, as the backend lists them. */
const BY_NAME = new Intl.Collator('en', { numeric: true });

interface MapEditorProps {
  readonly hoaId: number;
  /** A Product Owner, who edits as hoa-hub support. */
  readonly asSupport: boolean;
}

/** The map editor of one HOA (add-map, editing). */
export function MapEditor({ hoaId, asSupport }: MapEditorProps) {
  const opened = useQuery({
    queryKey: ['map', 'editor', hoaId],
    queryFn: () => openEditor(hoaId),
    // Opening takes the lock, and the draft here is ahead of the backend's. So
    // it loads once, and again only when asked.
    staleTime: Infinity,
    gcTime: 0,
  });
  const { data } = opened;
  const [published, setPublished] = useState<Published>();
  const summary =
    data === undefined || published !== undefined
      ? ''
      : data.publishedAt === null
        ? 'Draft · nothing is published yet'
        : `Draft · members still see the version published ${DATE.format(data.publishedAt)}`;

  const editAgain = async () => {
    await opened.refetch();
    setPublished(undefined);
  };

  const title = asSupport && data !== undefined ? `${data.hoaName} · Edit map` : 'Edit map';
  const back = asSupport
    ? { to: `/hoas/${String(hoaId)}`, name: data?.hoaName ?? 'the HOA' }
    : { to: '/map', name: 'the map' };
  const supportNote =
    asSupport && data !== undefined ? (
      <p className={styles.support}>
        <b>You edit as support.</b> The admins of {data.hoaName} will see that.
      </p>
    ) : null;
  /** Everything but the map with its tools is a page like the others. */
  const inPage = (content: ReactNode) => (
    <DeskPage title={title} summary={summary} back={back}>
      {supportNote}
      {content}
    </DeskPage>
  );

  if (data === undefined) {
    return inPage(<Loaded query={opened}>{() => null}</Loaded>);
  }
  if (published !== undefined) {
    return inPage(
      <Sheet title="Published">
        <output className={styles.text}>
          Members now see version {published.number}
          {published.from === undefined
            ? null
            : `, which is version ${String(published.from)} again`}
          . Others can edit the map now.
        </output>
        <div className={styles.part}>
          <Button
            kind="secondary"
            busy={opened.isFetching}
            onPress={() => {
              void editAgain();
            }}
          >
            Edit the map again
          </Button>
        </div>
      </Sheet>,
    );
  }
  return (
    <Opened
      // A fresh load starts over.
      key={opened.dataUpdatedAt}
      hoaId={hoaId}
      opened={data}
      isLoading={opened.isFetching}
      asSupport={asSupport}
      page={{ title, summary, back }}
      supportNote={supportNote}
      inPage={inPage}
      onReload={() => void opened.refetch()}
      onPublished={setPublished}
    />
  );
}

/** What the page says around the editor. */
interface PageWords {
  readonly title: string;
  readonly summary: string;
  readonly back: BackTo;
}

interface OpenedProps {
  readonly hoaId: number;
  readonly opened: OpenedEditor;
  readonly asSupport: boolean;
  readonly isLoading: boolean;
  readonly page: PageWords;
  readonly supportNote: ReactNode;
  readonly inPage: (content: ReactNode) => ReactNode;
  readonly onReload: () => void;
  readonly onPublished: (published: Published) => void;
}

function Opened({
  hoaId,
  opened,
  asSupport,
  isLoading,
  page,
  supportNote,
  inPage,
  onReload,
  onPublished,
}: OpenedProps) {
  const { editor, shapes, lots, revision } = opened;
  const whose = { hoaId, accountId: opened.yourAccountId };
  const [kept] = useState(() => (editor.isYou ? fitChanges(keptChanges(whose), shapes, lots) : []));
  const [session, setSession] = useState(() =>
    editor.isYou && kept.length === 0 ? new DraftSession(whose, shapes, revision) : null,
  );

  if (!editor.isYou) {
    return inPage(
      <>
        <Note>{editor.name} is editing. You can only look until they leave.</Note>
        <div className={styles.part}>
          <Button kind="secondary" busy={isLoading} onPress={onReload}>
            Check again
          </Button>
        </div>
        <LookOnly hoaId={hoaId} draft={shapes} lots={lots} />
      </>,
    );
  }
  if (session === null) {
    return inPage(
      <Sheet title="Changes that were not saved">
        <p className={styles.text}>
          {kept.length === 1 ? 'One change' : `${String(kept.length)} changes`} from last time did
          not reach us. {kept.length === 1 ? 'It is' : 'They are'} still on this device.
        </p>
        <div className={styles.answers}>
          <Button
            onPress={() => {
              setSession(new DraftSession(whose, shapes, revision, kept));
            }}
          >
            Put them back
          </Button>
          <Button
            kind="secondary"
            onPress={() => {
              keepChanges(whose, []);
              setSession(new DraftSession(whose, shapes, revision));
            }}
          >
            Throw them away
          </Button>
        </div>
      </Sheet>,
    );
  }
  return (
    <Workspace
      hoaId={hoaId}
      session={session}
      listed={lots}
      lotAreas={opened.lotAreas}
      asSupport={asSupport}
      page={page}
      supportNote={supportNote}
      isLoading={isLoading}
      onReload={onReload}
      onPublished={onPublished}
    />
  );
}

function LookOnly({
  hoaId,
  draft,
  lots,
}: {
  readonly hoaId: number;
  readonly draft: Draft;
  readonly lots: readonly Lot[];
}) {
  const shapes = useMapShapes(draft, null);
  const { plan, warning, noteMissing } = usePlan(hoaId, draft.plan);
  return (
    <>
      {warning}
      <div className={styles.workspace}>
        <div className={styles.map}>
          <EditorMap
            label="Map draft"
            shapes={shapes}
            tool={null}
            selected={null}
            onDraw={ignore}
            onDrawing={ignore}
            onSelect={ignore}
            onReshape={ignore}
            spots={NO_SPOTS}
            onCopy={ignore}
            plan={plan}
            onPlacePlan={ignore}
            onPlanMissing={noteMissing}
            onView={ignore}
            clearTo={ignore}
          />
        </div>
        <div className={styles.sheets}>
          <NotOnMap lots={lotsNotOnMap(draft, lots)} />
        </div>
      </div>
    </>
  );
}

function ignore(): undefined {
  // Nothing on this map can be changed, and nothing lies over it.
}

/** A lot that is being copied, again and again until the admin is done. */
interface Copying {
  /** The first lot and its copies, by their keys. After an undo it goes on from the one before. */
  readonly trail: readonly string[];
  /** Only every second number, to stay on the odd or the even side. */
  readonly isSkipping: boolean;
  /** What the next copy is, when it is not simply the lot that follows. */
  readonly picked: { readonly lot: BlockLotName | undefined } | null;
  /** The village or phase of the lots that are new. */
  readonly areaId: number | null;
}

function Workspace({
  hoaId,
  session,
  listed,
  lotAreas,
  asSupport,
  page,
  supportNote,
  isLoading,
  onReload,
  onPublished,
}: {
  readonly hoaId: number;
  readonly session: DraftSession;
  /** The lot list as the editor opened with it. */
  readonly listed: readonly Lot[];
  readonly lotAreas: readonly Lot[];
  readonly asSupport: boolean;
  readonly page: PageWords;
  readonly supportNote: ReactNode;
  readonly isLoading: boolean;
  readonly onReload: () => void;
  readonly onPublished: (published: Published) => void;
}) {
  const { draft, state, canUndo, revision } = useSyncExternalStore(
    session.subscribe,
    session.getView,
  );
  const [tool, setTool] = useState<Tool>('select');
  const [picked, setSelected] = useState<string | null>(null);
  const [copying, setCopying] = useState<Copying | null>(null);
  /** What was asked for beside the map. A block or a shape that is open goes before it. */
  const [asked, setAsked] = useState<'lists' | 'versions' | 'plan' | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const work = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const notesEnd = useRef<HTMLSpanElement>(null);
  /** The pin that gets the next traced shape. */
  const [pin, setPin] = useState<string | null>(null);
  /** The lot that was picked to be drawn. Those after it on the list follow. */
  const [drawNext, setDrawNext] = useState<number | null>(null);
  /** An outlined block that is not on the draft yet. */
  const [block, setBlock] = useState<Block | null>(null);
  const [isBadOutline, setIsBadOutline] = useState(false);
  /** Corners or points of the shape that is being drawn. */
  const [points, setPoints] = useState(0);
  /** The fields of the open shape start over after an undo. */
  const [undone, setUndone] = useState(0);
  const isStopped = state.kind === 'stopped';
  const { plan, warning, noteMissing } = usePlan(hoaId, draft.plan);
  const area = useRef<Area>(undefined);
  /** Lots that went on the lot list with a split block. They stay on it after an undo. */
  const [newLots, setNewLots] = useState<readonly Lot[]>([]);
  const lots = useMemo(
    () =>
      newLots.length === 0
        ? listed
        : [...listed, ...newLots].toSorted((a, b) => BY_NAME.compare(a.name, b.name)),
    [listed, newLots],
  );
  const notOnMap = useMemo(() => lotsNotOnMap(draft, lots), [draft, lots]);
  const split = useMemo(
    () => (block === null ? null : splitBlock(block, notOnMap, lots)),
    [block, notOnMap, lots],
  );
  const problems = useProblems(hoaId, draft, state.kind === 'saved' ? revision : null);
  const marked = useMemo(() => markedKeys(problems), [problems]);
  const copied = useMemo(
    () => (copying === null || isStopped ? undefined : lastOf(copying.trail, draft)),
    [copying, draft, isStopped],
  );
  const selected = copied?.key ?? picked;
  const spots = useMemo(
    () =>
      copied === undefined
        ? NO_SPOTS
        : copySpots(
            copied.shape,
            draft.lots.filter(({ key }) => key !== copied.key).map(({ shape }) => shape),
          ),
    [copied, draft.lots],
  );
  const following =
    copying === null || copied === undefined
      ? undefined
      : lotAfter(copied.lotName, copying.isSkipping ? 2 : 1, notOnMap, lots);
  const nextCopy = copying?.picked === null ? following : copying?.picked?.lot;
  const drawn = useMapShapes(draft, selected, marked);
  const shapes = useMemo(
    () =>
      block === null || split === null || isStopped
        ? drawn
        : { ...drawn, lots: [...drawn.lots, ...toPreview(block, split)] },
    [drawn, block, split, isStopped],
  );
  const ready = nextLot(drawNext, lots, notOnMap);
  const open = findShape(draft, selected);

  useEffect(() => session.start(), [session]);

  const pickTool = (next: Tool) => {
    setTool(next);
    setCopying(null);
    setAsked(next === 'plan' ? 'plan' : null);
    setPin(null);
    setBlock(null);
    setIsBadOutline(false);
    if (next !== 'trace' && next !== 'pin') {
      setDrawNext(null);
    }
    if (next !== 'select') {
      setSelected(null);
    }
  };
  const change = (changed: Change) => {
    session.change(...withOneMainGate(changed, draft));
    if (changed.kind === 'removed') {
      setSelected(null);
    }
  };
  const addingLots = useMutation({
    mutationFn: ({ names, areaId }: { names: readonly string[]; areaId: number | null }) =>
      lotsOfBlock(hoaId, names, areaId),
  });
  const startBlock = (shape: Shape) => {
    const outline = toOutline(shape);
    setIsBadOutline(outline === undefined);
    if (outline !== undefined) {
      addingLots.reset();
      setBlock({ ...NEW_BLOCK, ...firstNumbering(notOnMap), outline });
    }
  };
  const putOnMap = (blockLots: readonly BlockLot[]) => {
    session.change(
      ...blockLots.map(({ lot, shape }) => ({
        kind: 'lot' as const,
        item: {
          key: crypto.randomUUID(),
          lotId: lot?.id ?? null,
          lotName: lot?.name ?? null,
          street: null,
          shape,
        },
      })),
    );
    setBlock(null);
  };
  const addBlock = () => {
    const blockLots = split?.lots ?? [];
    const names = blockLots.flatMap(({ lot }) => (lot?.id === null ? [lot.name] : []));
    if (names.length === 0) {
      putOnMap(blockLots);
      return;
    }
    addingLots.mutate(
      { names, areaId: block?.areaId ?? null },
      {
        onSuccess: (added) => {
          setNewLots((before) => [...before, ...added]);
          const byName = new Map(added.map((lot) => [lot.name, lot]));
          putOnMap(
            blockLots.map(({ lot, shape }) => ({
              lot: lot === undefined ? undefined : (byName.get(lot.name) ?? lot),
              shape,
            })),
          );
        },
      },
    );
  };
  const stopCopying = () => {
    setSelected(selected);
    setCopying(null);
  };
  const putCopy = (side: number) => {
    const spot = spots.find((each) => each.side === side);
    if (spot === undefined || addingLots.isPending) {
      return;
    }
    const put = (lot: BlockLotName | undefined) => {
      const key = crypto.randomUUID();
      session.change({
        kind: 'lot',
        item: {
          key,
          lotId: lot?.id ?? null,
          lotName: lot?.name ?? null,
          street: null,
          shape: spot.shape,
        },
      });
      setCopying((now) =>
        now === null ? null : { ...now, trail: [...now.trail, key], picked: null },
      );
    };
    if (nextCopy?.id !== null) {
      put(nextCopy);
      return;
    }
    addingLots.mutate(
      { names: [nextCopy.name], areaId: copying?.areaId ?? null },
      {
        onSuccess: (added) => {
          setNewLots((before) => [...before, ...added]);
          put(added[0]);
        },
      },
    );
  };
  const addDrawn = (shape: Shape) => {
    if (tool === 'block') {
      startBlock(shape);
      return;
    }
    const pinned = draft.lots.find(({ key }) => key === pin);
    const added = newShape(
      shape,
      tool,
      pinned ?? (ready && { lotId: ready.id, lotName: ready.name }),
    );
    session.change(added);
    // Its lot is known when they are drawn one after another, so the map stays free for the next.
    setSelected(ready !== undefined && pinned === undefined ? null : added.item.key);
    setPin(null);
    if (
      ready !== undefined &&
      nextLot(
        ready.id,
        lots,
        notOnMap.filter(({ id }) => id !== ready.id),
      ) === undefined
    ) {
      // That was the last one on the list.
      setDrawNext(null);
      setTool('select');
    }
    // Lots and roads come many in a row. A place is named first.
    if (tool === 'place' || pinned !== undefined) {
      setTool('select');
    }
  };

  const changePlan = (changed: Draft['plan']) => {
    session.change({ kind: 'plan', item: { key: PLAN_KEY, plan: changed } });
  };
  const addPlan = ({ fileKey, width, height }: StoredPicture) => {
    if (area.current !== undefined) {
      changePlan({
        fileKey,
        corners: {
          type: 'MultiPoint',
          coordinates: placeInView(area.current, { width, height }),
        },
        opacityPercent: NEW_PLAN_OPACITY,
      });
    }
  };
  const addPhoto = (key: string, photoKey: string) => {
    // As the place is by now. It may have been changed or taken off while the photo was sent.
    const place = session.getView().draft.places.find((each) => each.key === key);
    if (place !== undefined) {
      session.change({ kind: 'place', item: { ...place, photoKey } });
    }
  };

  const openLists = (button: HTMLButtonElement) => {
    opener.current = button;
    setSelected(null);
    setCopying(null);
    setAsked('lists');
  };
  const openFromList = (key: string) => {
    pickTool('select');
    // The list is there again once the shape is closed.
    setAsked('lists');
    setSelected(key);
  };
  const closeCard = () => {
    if (block !== null) {
      setBlock(null);
    } else if (copied !== undefined) {
      stopCopying();
    } else if (open !== undefined) {
      setSelected(null);
    } else {
      setAsked(null);
      opener.current?.focus();
    }
  };
  const toFix =
    problems.filter(({ kind }) => kind !== 'lot_not_linked').length +
    draft.lots.filter(({ lotId }) => lotId === null).length;
  const beside = isStopped ? null : block !== null && split !== null ? (
    <BlockForm
      block={block}
      split={split}
      notOnMap={notOnMap}
      lotAreas={lotAreas}
      isAdding={addingLots.isPending}
      error={addingLots.error}
      onChange={setBlock}
      onAdd={addBlock}
      onCancel={() => {
        setBlock(null);
      }}
    />
  ) : copying !== null && copied !== undefined ? (
    <CopyForm
      from={copied.lotName}
      following={following}
      next={nextCopy}
      notOnMap={notOnMap}
      lotAreas={lotAreas}
      areaId={copying.areaId}
      isSkipping={copying.isSkipping}
      isFull={spots.length === 0}
      error={addingLots.error}
      onPick={(lot) => {
        setCopying({ ...copying, picked: { lot } });
      }}
      onPickArea={(areaId) => {
        setCopying({ ...copying, areaId });
      }}
      onSkip={(isSkipping) => {
        setCopying({ ...copying, isSkipping, picked: null });
      }}
      onDone={stopCopying}
    />
  ) : points > 0 ? null : open !== undefined ? ( // While something is drawn, the map stays free.
    <ShapeForm
      key={`${open.item.key} ${String(undone)}`}
      hoaId={hoaId}
      shape={open}
      notOnMap={notOnMap}
      onChange={change}
      onPhotoAdded={addPhoto}
      onTraceShape={() => {
        pickTool('trace');
        setDrawNext(null);
        setPin(open.item.key);
      }}
      onCopy={() => {
        addingLots.reset();
        setCopying({ trail: [open.item.key], isSkipping: false, picked: null, areaId: null });
      }}
    />
  ) : asked === 'plan' ? (
    <PlanForm hoaId={hoaId} plan={draft.plan} onAdded={addPlan} onChange={changePlan} />
  ) : asked === 'versions' ? (
    <Versions hoaId={hoaId} session={session} onPublished={onPublished} />
  ) : asked === 'lists' ? (
    <>
      <ToFix problems={problems} draft={draft} onOpen={openFromList} />
      <WithoutLot lots={draft.lots} onOpen={openFromList} />
      <LotsProgress lots={lots} notOnMap={notOnMap} />
      <NotOnMap
        lots={notOnMap}
        readyLotId={ready?.id}
        onDraw={(lotId) => {
          pickTool(tool === 'pin' ? 'pin' : 'trace');
          setDrawNext(lotId);
        }}
      />
    </>
  ) : null;

  return (
    <FullPage
      title={page.title}
      back={page.back}
      status={
        <p className={styles.saved}>
          <span className={styles.summary}>{page.summary}. </span>
          <span>
            <SaveWords state={state} />
          </span>
          {lots.length === 0 ? null : (
            <>
              {' '}
              <span>
                {lots.length - notOnMap.length} of {lots.length} lots on the map.
              </span>
            </>
          )}
        </p>
      }
      actions={
        <>
          <button
            type="button"
            className={styles.small}
            disabled={!canUndo}
            onClick={() => {
              session.undo();
              setUndone(undone + 1);
            }}
          >
            <TabIcon name="undo" />
            <span data-rest="">Undo</span>
          </button>
          <button
            type="button"
            className={styles.small}
            aria-expanded={asked === 'versions'}
            disabled={isStopped}
            onClick={({ currentTarget }) => {
              opener.current = currentTarget;
              setSelected(null);
              setCopying(null);
              setBlock(null);
              setAsked('versions');
            }}
          >
            Versions
          </button>
          {isStopped ? null : (
            <div className={styles.publish}>
              <PublishButton
                hoaId={hoaId}
                session={session}
                draft={draft}
                asSupport={asSupport}
                onPublished={onPublished}
              />
            </div>
          )}
        </>
      }
    >
      {supportNote}
      <div
        ref={work}
        className={beside === null ? styles.work : `${styles.work} ${styles.withCard}`}
      >
        <div className={styles.canvas}>
          <div className={styles.fill}>
            <EditorMap
              label="Map draft"
              shapes={shapes}
              tool={isStopped || block !== null || copied !== undefined ? null : tool}
              selected={selected}
              onDraw={addDrawn}
              onDrawing={setPoints}
              onSelect={(key) => {
                setAsked(null);
                setSelected(key);
              }}
              onReshape={(key, shape) => {
                const reshaped = withShape(findShape(draft, key), shape);
                if (reshaped !== undefined) {
                  session.change(reshaped);
                }
              }}
              spots={spots}
              onCopy={putCopy}
              plan={plan}
              onPlacePlan={(coordinates) => {
                if (draft.plan !== null) {
                  changePlan({ ...draft.plan, corners: { type: 'MultiPoint', coordinates } });
                }
              }}
              onPlanMissing={noteMissing}
              onView={(seen) => {
                area.current = seen;
              }}
              clearTo={() => clearPart(work.current, card.current, notesEnd.current)}
            >
              {isStopped ? null : (
                <>
                  {ready === undefined ? null : (
                    <output className={styles.ready}>Now drawing {ready.name}.</output>
                  )}
                  <ToolGuide
                    tool={tool}
                    progress={{
                      points,
                      hasOpenShape: open !== undefined,
                      hasBlock: block !== null,
                      hasPlan: draft.plan !== null,
                      isCopying: copied !== undefined,
                    }}
                  />
                </>
              )}
              <SaveNote state={state} isLoading={isLoading} onReload={onReload} />
              {warning}
              {isBadOutline ? (
                <Warning>
                  This block cannot be split. Outline it with four corners that do not cross or
                  point inward.
                </Warning>
              ) : null}
              {toFix === 0 || isStopped ? null : (
                <button
                  type="button"
                  className={`${styles.small} ${styles.toFix}`}
                  onClick={({ currentTarget }) => {
                    openLists(currentTarget);
                  }}
                >
                  {toFix} to fix
                </button>
              )}
              <span ref={notesEnd} />
            </EditorMap>
          </div>
        </div>
        {isStopped ? null : (
          <ToolBar
            tool={tool}
            onMap={lots.length - notOnMap.length}
            total={lots.length}
            isListOpen={asked === 'lists'}
            onPick={(next, button) => {
              opener.current = button;
              pickTool(next);
            }}
            onList={openLists}
          />
        )}
        {beside === null ? null : (
          <div ref={card} className={styles.card}>
            <div className={styles.close}>
              <button type="button" aria-label="Close" onClick={closeCard}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {beside}
          </div>
        )}
      </div>
    </FullPage>
  );
}

/** Where the map can be seen beside an open card, or between it and the notes on a phone. */
function clearPart(
  work: HTMLElement | null,
  card: HTMLElement | null,
  notesEnd: HTMLElement | null,
): ClearPart | undefined {
  if (work === null || card === null) {
    return undefined;
  }
  // By their sizes, because the card may still be on its way in.
  const { top, right, bottom, left } = work.getBoundingClientRect();
  const notes = notesEnd?.getBoundingClientRect();
  return card.offsetWidth === work.clientWidth
    ? {
        top: notes?.bottom ?? top,
        right,
        bottom: bottom - card.offsetHeight,
        left,
      }
    : // The notes start where the tools end.
      { top, right: right - card.offsetWidth, bottom, left: notes?.left ?? left };
}

/** The tools, and the list of lots that still have to be drawn. The mark slides to the tool in hand. */
function ToolBar({
  tool,
  onMap,
  total,
  isListOpen,
  onPick,
  onList,
}: {
  readonly tool: Tool;
  /** How many lots are on the map. */
  readonly onMap: number;
  /** How many there are on the lot list. */
  readonly total: number;
  readonly isListOpen: boolean;
  readonly onPick: (tool: Tool, button: HTMLButtonElement) => void;
  readonly onList: (button: HTMLButtonElement) => void;
}) {
  const lit = TOOLS.findIndex((each) => each.tool === tool);
  return (
    <fieldset
      className={styles.tools}
      // Its place in one column, and in lines of four.
      style={{ '--lit': lit, '--lit-line': Math.floor(lit / 4), '--lit-in-line': lit % 4 }}
    >
      <legend>Tools</legend>
      {TOOLS.map(({ tool: each, label, icon }) => (
        <button
          key={each}
          type="button"
          className={styles.tool}
          aria-pressed={tool === each}
          onClick={({ currentTarget }) => {
            onPick(each, currentTarget);
          }}
        >
          <TabIcon name={icon} />
          {label}
        </button>
      ))}
      <button
        type="button"
        className={styles.tool}
        aria-expanded={isListOpen}
        onClick={({ currentTarget }) => {
          onList(currentTarget);
        }}
      >
        <TabIcon name="list" />
        Lots{' '}
        <span className={styles.howMany}>
          {onMap} of {total}
        </span>
      </button>
    </fieldset>
  );
}

/** The last of these lots that is still on the draft. */
function lastOf(keys: readonly string[], { lots }: Draft): DraftLot | undefined {
  return keys
    .map((key) => lots.find((lot) => lot.key === key))
    .findLast((lot) => lot !== undefined);
}

/** The picked lot, or the first one after it on the lot list that is not on the map. */
function nextLot(
  picked: number | null,
  lots: readonly Lot[],
  notOnMap: readonly Lot[],
): Lot | undefined {
  const from = lots.findIndex(({ id }) => id === picked);
  const left = new Set(notOnMap.map(({ id }) => id));
  return from === -1 ? undefined : lots.slice(from).find(({ id }) => left.has(id));
}

/** Whether the work is safe, in the bar. What is wrong is said on the map. */
function SaveWords({ state }: { readonly state: SaveState }) {
  switch (state.kind) {
    case 'saving':
      return 'Saving…';
    case 'saved':
      return 'All changes are saved.';
    case 'not_saved':
    case 'stopped':
    default:
      return 'Not saved.';
  }
}

/** What went wrong with saving. */
function SaveNote({
  state,
  isLoading,
  onReload,
}: {
  readonly state: SaveState;
  readonly isLoading: boolean;
  readonly onReload: () => void;
}) {
  if (state.kind === 'stopped') {
    return (
      <>
        <Warning>{state.message}</Warning>
        <div className={styles.part}>
          <Button busy={isLoading} onPress={onReload}>
            Load the latest map
          </Button>
        </div>
      </>
    );
  }
  return state.kind === 'not_saved' ? (
    <Warning>
      Not saved yet. Your changes are kept on this device, and we keep trying to save them.
    </Warning>
  ) : null;
}

/** What the backend found on the draft as it was last saved. Asked again after each save. */
function useProblems(
  hoaId: number,
  draft: Draft,
  /** Nothing while there are changes that are not saved. */
  revision: string | null,
): readonly MapProblem[] {
  const { data } = useQuery({
    queryKey: ['map', 'problems', hoaId, revision],
    queryFn: ({ signal }) => checkDraft(hoaId, signal),
    enabled: revision !== null,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
  });
  return useMemo(() => stillThere(data?.problems ?? [], draft), [data, draft]);
}

/** What has to be fixed before publishing. Shapes without a lot have their own list. */
function ToFix({
  problems,
  draft,
  onOpen,
}: {
  readonly problems: readonly MapProblem[];
  readonly draft: Draft;
  readonly onOpen: (key: string) => void;
}) {
  const listed = problems.filter(({ kind }) => kind !== 'lot_not_linked');
  if (listed.length === 0) {
    return null;
  }
  return (
    <Sheet title={`Fix before publishing (${String(listed.length)})`}>
      <ul className={styles.list}>
        {listed.map((problem) => (
          <li key={JSON.stringify(problem)}>
            <button
              type="button"
              className={styles.open}
              onClick={() => {
                onOpen(problem.key);
              }}
            >
              {sentenceOf(problem, draft)}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Shapes to look at before publishing, because they belong to no lot. */
function WithoutLot({
  lots,
  onOpen,
}: {
  readonly lots: Draft['lots'];
  readonly onOpen: (key: string) => void;
}) {
  const unlinked = lots.filter(({ lotId }) => lotId === null);
  if (unlinked.length === 0) {
    return null;
  }
  return (
    <Sheet title={`Shapes without a lot (${String(unlinked.length)})`}>
      <ul className={styles.list}>
        {unlinked.map(({ key, lotName }, index) => (
          <li key={key}>
            <button
              type="button"
              className={styles.open}
              onClick={() => {
                onOpen(key);
              }}
            >
              {lotName === null
                ? `Shape ${String(index + 1)}: pick its lot`
                : `${lotName}: removed from the lot list`}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** The plan as the map draws it, with its picture, and what to say when the picture is not there. */
function usePlan(
  hoaId: number,
  plan: Draft['plan'],
): {
  readonly plan: PlanView | null;
  readonly warning: ReactNode;
  readonly noteMissing: () => void;
} {
  const link = usePictureLink(hoaId, plan?.fileKey ?? null);
  /** The address that did not give a picture. */
  const [broken, setBroken] = useState<string>();
  const { url } = link;
  const view = useMemo(
    () =>
      plan === null
        ? null
        : { url, corners: plan.corners.coordinates, opacityPercent: plan.opacityPercent },
    [plan, url],
  );
  const isMissing = plan !== null && (link.isMissing || (url !== undefined && url === broken));
  return {
    plan: view,
    warning: isMissing ? (
      <>
        <Warning>The plan image could not be shown. The rest of the map is fine.</Warning>
        <div className={styles.part}>
          <Button kind="secondary" onPress={link.askAgain}>
            Show the plan again
          </Button>
        </div>
      </>
    ) : null,
    noteMissing: () => {
      setBroken(url);
    },
  };
}

/** The draft as the map draws it. The same object until something on it changes. */
function useMapShapes(
  { lots, places, roads }: Draft,
  selected: string | null,
  marked: ReadonlySet<string> = NONE_MARKED,
): HoaShapes {
  return useMemo(
    () => ({
      lots: toMapLots(lots, selected, marked),
      places: places.map(({ key, name, shape }) => ({
        id: key,
        name,
        shape,
        mark: marked.has(key) ? 'problem' : undefined,
      })),
      roads: roads.map(({ key, name, shape }) => ({ id: key, name, shape })),
    }),
    [lots, places, roads, selected, marked],
  );
}

type OpenShape = Exclude<Change, { kind: 'plan' | 'removed' }>;

function findShape({ lots, places, roads }: Draft, key: string | null): OpenShape | undefined {
  const lot = lots.find((each) => each.key === key);
  if (lot !== undefined) {
    return { kind: 'lot', item: lot };
  }
  const place = places.find((each) => each.key === key);
  if (place !== undefined) {
    return { kind: 'place', item: place };
  }
  const road = roads.find((each) => each.key === key);
  return road === undefined ? undefined : { kind: 'road', item: road };
}

/** The same lot, place or road in a new shape. Nothing when that shape cannot be one. */
function withShape(open: OpenShape | undefined, shape: Shape): OpenShape | undefined {
  if (open?.kind === 'lot' && shape.type !== 'LineString') {
    return { kind: 'lot', item: { ...open.item, shape } };
  }
  if (open?.kind === 'place' && shape.type === 'Point') {
    return { kind: 'place', item: { ...open.item, shape } };
  }
  if (open?.kind === 'road' && shape.type === 'LineString') {
    return { kind: 'road', item: { ...open.item, shape } };
  }
  return undefined;
}

function newShape(
  shape: Shape,
  tool: Tool,
  /** What is known about the lot that is drawn. */
  known: Partial<Draft['lots'][number]> | undefined,
): OpenShape {
  const key = crypto.randomUUID();
  if (shape.type === 'LineString') {
    return { kind: 'road', item: { key, name: null, shape } };
  }
  if (tool === 'place' && shape.type === 'Point') {
    return {
      kind: 'place',
      item: {
        key,
        type: 'gate',
        name: '',
        openingHours: null,
        note: null,
        isMainGate: false,
        photoKey: null,
        shape,
      },
    };
  }
  return {
    kind: 'lot',
    item: { key, lotId: null, lotName: null, street: null, ...known, shape },
  };
}

/** A new main gate takes the mark from the old one. */
function withOneMainGate(change: Change, { places }: Draft): readonly Change[] {
  if (change.kind !== 'place' || !change.item.isMainGate) {
    return [change];
  }
  const before = places.filter(({ key, isMainGate }) => isMainGate && key !== change.item.key);
  return [
    ...before.map((item) => ({ kind: 'place' as const, item: { ...item, isMainGate: false } })),
    change,
  ];
}
