import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Navigate, useBlocker, useNavigate, useParams } from 'react-router';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button, ButtonLink } from '../../components/button.tsx';
import { CheckList } from '../../components/check-list.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, Row, Rows } from '../../components/rows.tsx';
import { Confirmation, Note, Warning } from '../../components/slip.tsx';
import { IndexTabs } from '../../components/tabs.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { TextField } from '../../components/text-field.tsx';
import type { SiteContent, SitePart } from '../../hooks/use-site.ts';
import { fieldError, generalError } from '../../lib/form.ts';
import { PAGE_SIZE } from '../../lib/paging.ts';
import {
  DETAIL_FIELDS,
  type Field,
  HOME_GROUPS,
  isSame,
  PART_TEXT_MAX,
  PART_TITLE_MAX,
  textAt,
  withTextAt,
} from './app-pages-fields.ts';
import styles from './app-pages.module.css';
import {
  draftQuery,
  dropDraft,
  putLive,
  saveDraft,
  type SiteDraft,
  versionQuery,
  versionsQuery,
} from './site-api.ts';
import { DETAILS, Rich } from './site-text.tsx';

const HERE = '/app-pages';
const TABS = [
  { part: 'details', to: HERE, label: 'Name and contact' },
  { part: 'home', to: `${HERE}/home`, label: 'Home page' },
  { part: 'privacy', to: `${HERE}/privacy`, label: 'Privacy policy' },
  { part: 'terms', to: `${HERE}/terms`, label: 'Terms' },
  { part: 'versions', to: `${HERE}/versions`, label: 'Earlier versions' },
] as const;
type Part = (typeof TABS)[number]['part'];
type Paper = 'privacy' | 'terms';

const MOMENT = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * App and pages (add-public-pages, app-and-pages spec): where the Product
 * Owner changes the name of the app, who runs it, and every text of the home
 * page, the privacy policy and the terms. Nobody sees a change until it is
 * put live.
 */
export function AppPagesPage() {
  const { part = 'details' } = useParams();
  const draft = useQuery(draftQuery);
  // Counts up when the draft is replaced as a whole, so the fields start again from it.
  const [round, setRound] = useState(0);
  const tab = TABS.find((one) => one.part === part);
  if (tab === undefined) {
    return <Navigate to={HERE} replace />;
  }
  return (
    <DeskPage
      title="App and pages"
      summary="The name of the app, its home page, its privacy policy and its terms."
    >
      <Loaded query={draft}>
        {(loaded) => (
          <Editor
            key={round}
            draft={loaded}
            part={tab.part}
            onReplaced={() => {
              setRound(round + 1);
            }}
          />
        )}
      </Loaded>
    </DeskPage>
  );
}

function Editor({
  draft,
  part,
  onReplaced,
}: {
  readonly draft: SiteDraft;
  readonly part: Part;
  /** The draft on the backend is another one now: start again from it. */
  readonly onReplaced: () => void;
}) {
  const [content, setContent] = useState(draft.content);
  // What the backend holds. The fields are compared with it to know what is not saved yet.
  const [saved, setSaved] = useState(draft.content);
  const [asking, setAsking] = useState<'live' | 'drop' | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Set right before this screen sends the owner on itself, after it saved.
  const isLeavingSaved = useRef(false);

  const isUnsaved = !isSame(content, saved);
  const hasChanges = isUnsaved || draft.savedAt !== null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['site'] });

  const save = useMutation({
    mutationFn: async (toSave: SiteContent) => {
      await saveDraft(toSave);
      return toSave;
    },
    onSuccess: async (kept) => {
      setSaved(kept);
      await refresh();
    },
  });
  const drop = useMutation({
    mutationFn: dropDraft,
    onSuccess: async () => {
      await refresh();
      onReplaced();
    },
  });
  const publish = useMutation({
    mutationFn: async (tellEveryone: boolean) => {
      if (isUnsaved) {
        await save.mutateAsync(content);
      }
      await putLive(tellEveryone);
      return tellEveryone;
    },
    onSuccess: async (told) => {
      setAsking(null);
      setDone(
        told
          ? 'The pages are live. Everyone got a line in their notifications.'
          : 'The pages are live.',
      );
      await refresh();
    },
  });
  const takeAsDraft = useMutation({
    mutationFn: async (id: number) => {
      const { content: old } = await queryClient.fetchQuery(versionQuery(id));
      await saveDraft(old);
    },
    onSuccess: async () => {
      await refresh();
      onReplaced();
    },
  });

  // Leaving the screen would lose what was typed since the last save. Its own tabs keep it.
  const blocker = useBlocker(
    ({ nextLocation }) =>
      isUnsaved && !isLeavingSaved.current && !TABS.some(({ to }) => to === nextLocation.pathname),
  );
  // The browser asks in its own words when the tab is closed or reloaded (WEB-2).
  useEffect(() => {
    if (!isUnsaved) {
      return undefined;
    }
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => {
      window.removeEventListener('beforeunload', ask);
    };
  }, [isUnsaved]);

  const type = (path: string, text: string) => {
    setDone(null);
    setContent((before) => withTextAt(before, path, text));
  };
  const seeDraft = async () => {
    if (isUnsaved) {
      await save.mutateAsync(content);
    }
    isLeavingSaved.current = true;
    await navigate(`${HERE}/see/draft/${part === 'privacy' || part === 'terms' ? part : 'home'}`);
  };
  const empty = DETAILS.filter(({ key }) => content.details[key].trim() === '');
  const problem = generalError(save.error ?? publish.error ?? drop.error ?? takeAsDraft.error, []);

  return (
    <div className={styles.editor}>
      <p className={styles.state}>
        <StateLine draft={draft} hasChanges={hasChanges} />{' '}
        {isUnsaved ? <b>Your last changes are not saved yet.</b> : null}
      </p>
      {blocker.state === 'blocked' ? (
        <AskFirst
          question="Leave without saving? What you typed since the last save will be lost."
          yes="Leave"
          no="Stay here"
          busy={false}
          onYes={() => {
            blocker.proceed();
          }}
          onNo={() => {
            blocker.reset();
          }}
        />
      ) : null}
      {asking === 'live' ? (
        empty.length > 0 ? (
          <div className={styles.question}>
            <Warning>
              Some details are still empty. Fill in{' '}
              {new Intl.ListFormat('en').format(empty.map(({ label }) => label.toLowerCase()))}{' '}
              under Name and contact first.
            </Warning>
            <Button
              kind="secondary"
              onPress={() => {
                setAsking(null);
                void navigate(HERE);
              }}
            >
              Fill them in
            </Button>
          </div>
        ) : (
          <form
            className={styles.question}
            onSubmit={(event) => {
              event.preventDefault();
              publish.mutate(new FormData(event.currentTarget).get('tell') === 'everyone');
            }}
          >
            <h2 className={styles.questionTitle}>Put these pages live?</h2>
            <p className={styles.help}>
              Everyone who opens the site sees them right away. The date on the privacy policy and
              the terms moves to today when one of them, or a detail, changed.
            </p>
            {draft.live === null ? null : (
              <>
                <CheckList
                  legend="In the app"
                  name="tell"
                  choices={[{ value: 'everyone', label: 'Tell everyone in the app' }]}
                  initial={['everyone']}
                />
                <p className={styles.help}>
                  For an important change. Leave it off for a typing mistake.
                </p>
              </>
            )}
            <div className={styles.buttons}>
              <Button busy={publish.isPending}>Put live</Button>
              <Button
                kind="secondary"
                onPress={() => {
                  setAsking(null);
                }}
              >
                Not yet
              </Button>
            </div>
          </form>
        )
      ) : asking === 'drop' ? (
        <AskFirst
          question="Drop your changes? The fields go back to the version that is live."
          yes="Drop my changes"
          no="Keep them"
          busy={drop.isPending}
          onYes={() => {
            drop.mutate();
          }}
          onNo={() => {
            setAsking(null);
          }}
        />
      ) : (
        <div className={styles.buttons}>
          <Button
            isOff={!hasChanges && draft.live !== null}
            onPress={() => {
              setDone(null);
              setAsking('live');
            }}
          >
            {!hasChanges && draft.live !== null ? 'Nothing new to put live' : 'Put live'}
          </Button>
          <Button
            kind="secondary"
            busy={save.isPending}
            isOff={!isUnsaved}
            onPress={() => {
              save.mutate(content);
            }}
          >
            {isUnsaved ? 'Save draft' : 'Draft saved'}
          </Button>
          <Button kind="secondary" busy={save.isPending} onPress={() => void seeDraft()}>
            See the whole page
          </Button>
          {draft.live !== null && hasChanges ? (
            <Button
              kind="quiet"
              onPress={() => {
                setAsking('drop');
              }}
            >
              Drop my changes
            </Button>
          ) : null}
        </div>
      )}
      {problem === null ? null : <Warning>{problem}</Warning>}
      {done === null ? null : <Confirmation>{done}</Confirmation>}
      <IndexTabs label="Parts of App and pages" tabs={TABS} />
      {part === 'details' ? (
        <section className={styles.sheet}>
          <Fields fields={DETAIL_FIELDS} content={content} error={save.error} onType={type} />
          <p className={styles.help}>
            The pages fill these in by themselves, wherever a text says {'{app name}'}, {'{run by}'}
            , {'{support email}'}, {'{data protection officer}'} or {'{address}'}.
          </p>
          <Note>
            Inside the app, in emails and under the app’s icon the name stays HOA Hub for now.
            Google keeps its own copy of the name and of the links to these pages, so update them
            there too.
          </Note>
        </section>
      ) : part === 'home' ? (
        <>
          {HOME_GROUPS.map(({ title, fields }, index) => (
            <Fold key={title} title={title} isOpenAtFirst={index === 0}>
              <Fields fields={fields} content={content} error={save.error} onType={type} />
            </Fold>
          ))}
          <p className={styles.help}>
            The photos, their order and the sample pictures stay the same.
          </p>
        </>
      ) : part === 'versions' ? (
        <Versions
          liveId={draft.live?.id ?? null}
          busy={takeAsDraft.isPending}
          onTake={(id) => {
            takeAsDraft.mutate(id);
          }}
        />
      ) : (
        <Parts
          key={part}
          paper={part}
          content={content}
          error={save.error}
          onType={type}
          onParts={(parts) => {
            setDone(null);
            setContent({ ...content, [part]: parts });
          }}
        />
      )}
    </div>
  );
}

/** Whether people see these pages, and whether the owner has changes they do not see. */
function StateLine({
  draft,
  hasChanges,
}: {
  readonly draft: SiteDraft;
  readonly hasChanges: boolean;
}) {
  if (draft.live === null) {
    return 'Not live yet. Visitors to the site get the sign-in form until you put it live.';
  }
  const when = MOMENT.format(draft.live.publishedAt);
  return hasChanges
    ? `You have changes that people can’t see yet. The version of ${when} is live.`
    : `Live since ${when}. Everyone sees this version.`;
}

/** A group of fields that opens and closes, so a long form shows its headings first. */
function Fold({
  title,
  isOpenAtFirst = false,
  children,
}: {
  readonly title: string;
  readonly isOpenAtFirst?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <details className={styles.fold} open={isOpenAtFirst}>
      <summary>{title}</summary>
      <div className={styles.folded}>{children}</div>
    </details>
  );
}

function Fields({
  fields,
  content,
  error,
  onType,
}: {
  readonly fields: readonly Field[];
  readonly content: SiteContent;
  /** What the backend said about the last save. */
  readonly error: Error | null;
  readonly onType: (path: string, text: string) => void;
}) {
  return fields.map(({ path, label, isLong = false, max, hint }) => {
    const shared = {
      label,
      name: path,
      defaultValue: textAt(content, path),
      maxLength: max,
      error: fieldError(error, path),
      onType: (text: string) => {
        onType(path, text);
      },
      ...(hint === undefined ? {} : { hint }),
    };
    return isLong ? (
      <TextArea key={path} {...shared} />
    ) : (
      <TextField key={path} {...shared} type="text" autoComplete="off" />
    );
  });
}

/** The parts of the privacy policy or of the terms: each can be changed, moved and removed, and one can be added. */
function Parts({
  paper,
  content,
  error,
  onType,
  onParts,
}: {
  readonly paper: Paper;
  readonly content: SiteContent;
  readonly error: Error | null;
  readonly onType: (path: string, text: string) => void;
  readonly onParts: (parts: SitePart[]) => void;
}) {
  const parts = content[paper];
  const [open, setOpen] = useState<number | null>(null);
  // Counts up when parts change places, so each field starts again from the part that is now there.
  const [order, setOrder] = useState(0);
  const change = (next: SitePart[], nowOpen: number | null) => {
    onParts(next);
    setOpen(nowOpen);
    setOrder(order + 1);
  };
  const swap = (index: number, other: number) => {
    const next = [...parts];
    const [one, two] = [next[index], next[other]];
    if (one !== undefined && two !== undefined) {
      next[index] = two;
      next[other] = one;
      change(next, other);
    }
  };
  return (
    <>
      {parts.map((part, index) => {
        const at = `${paper}.${String(index)}`;
        const isOpen = open === index;
        return (
          // The parts have no name of their own. `order` gives them new keys when they change places.
          <section key={`${String(order)}:${String(index)}`} className={styles.fold}>
            <h2 className={styles.partName}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  setOpen(isOpen ? null : index);
                }}
              >
                {part.title.trim() === '' ? 'New part' : part.title}
              </button>
            </h2>
            {isOpen ? (
              <div className={styles.folded}>
                {part.isFact ? (
                  <Note>
                    This part says what the app really does. Changing the words does not change the
                    app, so keep it true.
                  </Note>
                ) : null}
                <div className={styles.sides}>
                  <div className={styles.long}>
                    <Fields
                      fields={[
                        { path: `${at}.title`, label: 'Title', max: PART_TITLE_MAX },
                        {
                          path: `${at}.text`,
                          label: 'Text',
                          isLong: true,
                          max: PART_TEXT_MAX,
                          hint: 'Start a line with - for a dot, or with = for a row, such as “= Your home: Your HOA and lot”.',
                        },
                      ]}
                      content={content}
                      error={error}
                      onType={onType}
                    />
                  </div>
                  <div className={styles.reads}>
                    <p className={styles.readsLabel}>How it reads</p>
                    <h3>{part.title}</h3>
                    <Rich text={part.text} details={content.details} />
                  </div>
                </div>
                <div className={styles.buttons}>
                  <Button
                    kind="secondary"
                    isOff={index === 0}
                    onPress={() => {
                      swap(index, index - 1);
                    }}
                  >
                    Move up
                  </Button>
                  <Button
                    kind="secondary"
                    isOff={index === parts.length - 1}
                    onPress={() => {
                      swap(index, index + 1);
                    }}
                  >
                    Move down
                  </Button>
                  <Button
                    kind="quiet"
                    isOff={parts.length === 1}
                    onPress={() => {
                      change(
                        parts.filter((_, other) => other !== index),
                        null,
                      );
                    }}
                  >
                    Remove this part
                  </Button>
                </div>
              </div>
            ) : null}
          </section>
        );
      })}
      <div className={styles.buttons}>
        <Button
          kind="secondary"
          isOff={parts.length >= 30}
          onPress={() => {
            change([...parts, { title: '', text: '', isFact: false }], parts.length);
          }}
        >
          Add a part
        </Button>
      </div>
    </>
  );
}

/** Every version that went live, so the owner can show what people agreed to. */
function Versions({
  liveId,
  busy,
  onTake,
}: {
  readonly liveId: number | null;
  readonly busy: boolean;
  readonly onTake: (id: number) => void;
}) {
  const [page, setPage] = useState(1);
  const versions = useQuery(versionsQuery(page));
  return (
    <Loaded query={versions}>
      {({ items, total }) =>
        total === 0 ? (
          <p className={styles.help}>
            Every version you put live is kept here, so you can show what people agreed to.
          </p>
        ) : (
          <>
            <Rows label="Earlier versions">
              {items.map(({ id, publishedAt, publishedBy }) => (
                <Row
                  key={id}
                  title={MOMENT.format(publishedAt)}
                  line={[
                    ...(id === liveId ? ['Live now'] : []),
                    publishedBy === null
                      ? 'Put live by someone who has left'
                      : `Put live by ${publishedBy}`,
                  ].join(' · ')}
                  end={
                    <div className={styles.buttons}>
                      <ButtonLink kind="secondary" to={`${HERE}/see/${String(id)}/privacy`}>
                        Read it
                      </ButtonLink>
                      {id === liveId ? null : (
                        <Button
                          kind="secondary"
                          busy={busy}
                          label={`Use the version of ${MOMENT.format(publishedAt)} as my draft`}
                          onPress={() => {
                            onTake(id);
                          }}
                        >
                          Use as my draft
                        </Button>
                      )}
                    </div>
                  }
                />
              ))}
            </Rows>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
          </>
        )
      }
    </Loaded>
  );
}
