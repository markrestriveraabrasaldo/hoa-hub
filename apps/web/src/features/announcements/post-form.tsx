import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { DateField } from '../../components/date-field.tsx';
import { Sheet, Sheets } from '../../components/desk.tsx';
import { LeaveQuestion } from '../../components/leave-question.tsx';
import { PhotoField } from '../../components/photo-field.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { RadioField } from '../../components/radio-field.tsx';
import { Leaders } from '../../components/rows.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { Switch } from '../../components/switch.tsx';
import { TextArea } from '../../components/text-area.tsx';
import { TextField } from '../../components/text-field.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import {
  type Audience,
  AUDIENCES,
  editPost,
  fetchNewPostFacts,
  fetchPlaceChoices,
  fetchPost,
  MAX_PHOTO_BYTES,
  type NewPostFacts,
  type Place,
  type PlaceChoices,
  type Post,
  sendPost,
  TEXT_LENGTH,
  TITLE_LENGTH,
} from './announcements-api.ts';
import styles from './announcements.module.css';
import { hasPlaces, PlacesField } from './places-field.tsx';
import {
  guardsText,
  isSame,
  pickable,
  pickedNames,
  placesText,
  reachOf,
  residentsText,
} from './places.ts';
import { PostPhoto, readerRows } from './post-parts.tsx';
import { Preview } from './preview.tsx';

const FIELDS = ['title', 'text', 'photo', 'audience', 'places', 'endsOn'];
const PHOTO_HINT = 'Optional. One JPEG or PNG of at most 10 MB.';
const COUNT = new Intl.NumberFormat('en');

const peopleText = (count: number) => (count === 1 ? '1 person' : `${COUNT.format(count)} people`);

/** Adds the picked photo. One that is too large is stopped here, and not after uploading all of it. */
function withPhoto(form: FormData, photo: File | undefined): FormData {
  if (photo !== undefined && photo.size > MAX_PHOTO_BYTES) {
    const message = 'Use a file of at most 10 MB.';
    throw new ApiError('invalid_input', message, [{ field: 'photo', message }]);
  }
  if (photo !== undefined) {
    form.set('photo', photo);
  }
  return form;
}

const placesQuestion = (residents: number) =>
  residents === 0
    ? 'Post this now? No resident lives there yet.'
    : `Post this to ${residentsText(residents)} now?`;

/** The form of a new post, once it is known how many people it reaches and how many Important posts are left today. */
export function NewPostForm({ hoaName }: { readonly hoaName: string }) {
  const facts = useQuery({
    queryKey: ['announcements', 'about-new'],
    queryFn: ({ signal }) => fetchNewPostFacts(signal),
  });
  const places = useQuery({
    queryKey: ['announcements', 'places'],
    queryFn: ({ signal }) => fetchPlaceChoices(signal),
    // Without them the form still posts to everyone and to all residents.
    retry: false,
  });
  return (
    <Loaded query={facts}>
      {(loaded) => (
        <NewPost
          hoaName={hoaName}
          facts={loaded}
          places={places.data}
          placesFailed={places.isError && places.data === undefined}
          placesBusy={places.isFetching}
          onPlacesAgain={() => void places.refetch()}
        />
      )}
    </Loaded>
  );
}

function NewPost({
  hoaName,
  facts,
  places,
  placesFailed,
  placesBusy,
  onPlacesAgain,
}: {
  readonly hoaName: string;
  readonly facts: NewPostFacts;
  readonly places: PlaceChoices | undefined;
  readonly placesFailed: boolean;
  readonly placesBusy: boolean;
  readonly onPlacesAgain: () => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // One key for this form, so a post that is sent twice is saved once.
  const [requestKey] = useState(() => crypto.randomUUID());
  const [photo, setPhoto] = useState<File>();
  const [audience, setAudience] = useState<Audience>('everyone');
  const [pressed, setPressed] = useState<readonly Place[]>([]);
  const [guardsSee, setGuardsSee] = useState(false);
  const [misses, setMisses] = useState(false);
  const [isImportant, setIsImportant] = useState(false);
  // The button was pressed once, and the form asks whether to post it to that many people.
  const [asks, setAsks] = useState(false);
  const page = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<Post>();
  // The preview was asked for before there was anything to show.
  const [lacksWords, setLacksWords] = useState(false);
  const sending = useMutation({
    mutationFn: (form: FormData) => sendPost(withPhoto(form, photo)),
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ['announcements'] });
      await navigate(`/announcements/${String(id)}`, { replace: true });
    },
    onError: () => {
      setAsks(false);
      // The number of Important posts left may have changed, and a phase or block may be gone.
      void queryClient.invalidateQueries({ queryKey: ['announcements', 'places'] });
      void queryClient.invalidateQueries({ queryKey: ['announcements', 'about-new'] });
    },
  });
  const { error } = sending;
  const warning = generalError(error, FIELDS);
  const toPlaces = audience === 'places' && places !== undefined ? places : undefined;
  // Only what is still on the list. A block can go when an admin renames its lots.
  const open = places === undefined ? [] : pickable(places);
  const picked = pressed.filter((place) => open.some((one) => isSame(one, place)));

  const showPreview = () => {
    const form = new FormData(page.current ?? undefined);
    const title = textOf(form, 'title').trim();
    const text = textOf(form, 'text').trim();
    const endsOn = textOf(form, 'endsOn');
    setLacksWords(title === '' || text === '');
    if (title !== '' && text !== '') {
      setPreview({
        id: 0,
        title,
        text,
        // It is still on this device.
        hasPhoto: false,
        isPinned: false,
        isImportant,
        postedOn: facts.today,
        editedOn: null,
        endsOn: endsOn === '' ? null : endsOn,
        isNew: true,
        places: toPlaces === undefined ? [] : pickedNames(toPlaces, picked),
      });
    }
  };

  return (
    <>
      <form
        ref={page}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!asks) {
            sending.reset();
            const nothing = audience === 'places' && picked.length === 0;
            setMisses(nothing);
            setAsks(!nothing);
            return;
          }
          const form = new FormData(event.currentTarget);
          form.set('important', String(isImportant));
          form.set('requestKey', requestKey);
          if (audience === 'places') {
            form.set('places', JSON.stringify(picked));
            form.set('guardsSee', String(guardsSee));
          }
          sending.mutate(form);
        }}
      >
        <LeaveQuestion
          what="announcement"
          isChanged={photo !== undefined || isImportant || guardsSee || pressed.length > 0}
        />
        <Sheets>
          <Sheet title="What you want to say">
            <div className={styles.form}>
              <Words error={error} />
              <PhotoField
                cropHint="Fills the notice board."
                label={photo === undefined ? 'Add one photo' : 'Choose another photo'}
                accept="image/jpeg,image/png"
                hint={PHOTO_HINT}
                picked={photo}
                onPick={setPhoto}
                error={fieldError(error, 'photo')}
              />
            </div>
          </Sheet>
          <Sheet title="How it goes out">
            <div className={styles.form}>
              <RadioField
                legend="Who sees it"
                name="audience"
                look="list"
                picked={audience}
                onPick={(value) => {
                  setAudience(AUDIENCES.find((one) => one === value) ?? 'everyone');
                }}
                choices={[
                  {
                    value: 'everyone',
                    label: 'Everyone',
                    line: `Residents, guards and admins · ${peopleText(facts.readers.everyone)}`,
                  },
                  {
                    value: 'residents',
                    label: 'Residents only',
                    line: `The guards do not see it · ${peopleText(facts.readers.residents)}`,
                  },
                  ...(places !== undefined && hasPlaces(places)
                    ? [
                        {
                          value: 'places',
                          label:
                            places.areas.length === 1 ? 'Some blocks' : 'Some phases or blocks',
                          line: 'Only the residents who live there',
                        },
                      ]
                    : []),
                ]}
                error={fieldError(error, 'audience')}
              />
              {placesFailed ? (
                <div>
                  <p className={styles.hint}>
                    Your phases and blocks did not load. You can still post to everyone or to all
                    residents.
                  </p>
                  <Button kind="quiet" busy={placesBusy} onPress={onPlacesAgain}>
                    Load them again
                  </Button>
                </div>
              ) : null}
              {toPlaces === undefined ? null : (
                <PlacesField
                  choices={toPlaces}
                  picked={picked}
                  onPick={(next) => {
                    setPressed(next);
                    setMisses(false);
                    setAsks(false);
                  }}
                  guardsSee={guardsSee}
                  onGuards={setGuardsSee}
                  error={
                    misses ? 'Choose at least one phase or block.' : fieldError(error, 'places')
                  }
                />
              )}
              <div className={styles.switchRow}>
                <div>
                  <p className={styles.label}>Important</p>
                  <p className={styles.hint}>
                    {facts.importantLeft === 0
                      ? 'Your HOA has posted 3 Important announcements today. The next one can go out tomorrow.'
                      : `Also emailed, once, to everyone who sees it. ${String(facts.importantLeft)} of 3 left today.`}
                  </p>
                </div>
                {facts.importantLeft === 0 ? null : (
                  <Switch
                    label="Important"
                    isOn={isImportant}
                    onSwitch={() => {
                      setIsImportant(!isImportant);
                    }}
                  />
                )}
              </div>
              <EndDate today={facts.today} error={fieldError(error, 'endsOn')} />
              <Note>
                <b>Do not name residents.</b> Everyone you choose above can read this, and the audit
                trail keeps who posted it.
              </Note>
              {warning === null ? null : <Warning>{warning}</Warning>}
              {asks ? (
                <AskFirst
                  question={
                    audience === 'places'
                      ? placesQuestion(toPlaces === undefined ? 0 : reachOf(toPlaces, picked))
                      : `Post this to ${peopleText(facts.readers[audience])} now?`
                  }
                  yes="Post now"
                  busy={sending.isPending}
                  onNo={() => {
                    setAsks(false);
                  }}
                >
                  {toPlaces === undefined ? null : (
                    <p className={styles.hint}>
                      For <b>{placesText(pickedNames(toPlaces, picked))}</b>.{' '}
                      {guardsSee
                        ? `${guardsText(toPlaces.guards)} of your HOA ${toPlaces.guards === 1 ? 'sees' : 'see'} it too.`
                        : 'Guards do not see it.'}
                    </p>
                  )}
                  <p className={styles.hint}>
                    {isImportant ? 'It is emailed at once. ' : ''}
                    After posting you can still change the title, the text, the photo and the end
                    date, but not who sees it or Important.
                  </p>
                </AskFirst>
              ) : (
                <>
                  {lacksWords ? <Warning>Write a title and a text first.</Warning> : null}
                  <Button kind="secondary" onPress={showPreview}>
                    See it first
                  </Button>
                  <Button>Post announcement</Button>
                </>
              )}
            </div>
          </Sheet>
        </Sheets>
      </form>
      {/* Not in the form, where Enter on one of its choices would send it. */}
      {preview === undefined ? null : (
        <Preview
          post={preview}
          photo={photo}
          hoaName={hoaName}
          onClose={() => {
            setPreview(undefined);
          }}
        />
      )}
    </>
  );
}

/** The title and the text, with how much of the text is used. */
function Words({ post, error }: { readonly post?: Post; readonly error: Error | null }) {
  const [length, setLength] = useState(post?.text.length ?? 0);
  return (
    <>
      <TextField
        label="Title"
        name="title"
        type="text"
        autoComplete="off"
        maxLength={TITLE_LENGTH}
        placeholder="e.g. No water on Saturday"
        hint="At most 100 characters."
        {...(post === undefined ? {} : { defaultValue: post.title })}
        error={fieldError(error, 'title')}
      />
      <TextArea
        label="Text"
        name="text"
        maxLength={TEXT_LENGTH}
        hint="Plain text. A web address is shown, but cannot be pressed."
        onType={(text) => {
          setLength(text.length);
        }}
        {...(post === undefined ? {} : { defaultValue: post.text })}
        error={fieldError(error, 'text')}
      />
      <p className={styles.count}>
        {COUNT.format(length)} of {COUNT.format(TEXT_LENGTH)}
      </p>
    </>
  );
}

/** The optional end date. A picked day can be taken off again. */
function EndDate({
  today,
  was = null,
  error,
}: {
  readonly today: string;
  /** The end date the post has now. One in the past can stay: the post then stays ended. */
  readonly was?: string | null;
  readonly error: string | undefined;
}) {
  const [day, setDay] = useState(was ?? '');
  // A new field, so that it starts empty again.
  const [fieldKey, setFieldKey] = useState(0);
  return (
    <div>
      <DateField
        key={fieldKey}
        label="Show it until (optional)"
        name="endsOn"
        empty="No end date"
        first={today}
        defaultValue={day}
        onPick={setDay}
        error={error}
      />
      <p className={styles.hint}>
        {day === ''
          ? 'It shows until an admin ends it.'
          : 'Residents and guards see it until the end of that day. Admins find it under Ended after that.'}
      </p>
      {day === '' ? null : (
        <Button
          kind="quiet"
          onPress={() => {
            setDay('');
            setFieldKey(fieldKey + 1);
          }}
        >
          Take the end date off
        </Button>
      )}
    </div>
  );
}

/** The form that changes a post. Who sees it and Important were set when it went out, and stay. */
export function EditPostForm({ id }: { readonly id: string }) {
  const post = useQuery({
    queryKey: ['announcements', 'post', id],
    queryFn: ({ signal }) => fetchPost(id, signal),
    // The form holds what was loaded once. A second load would not change what is typed.
    refetchOnWindowFocus: false,
  });
  const facts = useQuery({
    queryKey: ['announcements', 'about-new'],
    queryFn: ({ signal }) => fetchNewPostFacts(signal),
  });
  return (
    <Loaded query={post} shape="statement">
      {(loaded) => <EditPost key={loaded.id} post={loaded} today={facts.data?.today} />}
    </Loaded>
  );
}

function EditPost({ post, today }: { readonly post: Post; readonly today: string | undefined }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [photo, setPhoto] = useState<File>();
  const [removesPhoto, setRemovesPhoto] = useState(false);
  const saving = useMutation({
    mutationFn: async (form: FormData) => {
      form.set('photoChange', photo === undefined ? (removesPhoto ? 'remove' : 'keep') : 'replace');
      await editPost(post.id, withPhoto(form, photo));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['announcements'] });
      await navigate(`/announcements/${String(post.id)}`, { replace: true });
    },
  });
  const { error } = saving;
  const warning = generalError(error, FIELDS);
  const { admin } = post;
  const endedByHand = admin !== undefined && admin.endedOn !== null;
  const hasOldPhoto = post.hasPhoto && !removesPhoto && photo === undefined;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        saving.mutate(new FormData(event.currentTarget));
      }}
    >
      <LeaveQuestion what="announcement" isChanged={photo !== undefined || removesPhoto} />
      <Sheets>
        <Sheet title="What it says">
          <div className={styles.form}>
            <Words post={post} error={error} />
            {hasOldPhoto ? (
              <div>
                <p className={styles.fieldLabel}>Photo</p>
                <PostPhoto id={post.id} />
                <Button
                  kind="quiet"
                  onPress={() => {
                    setRemovesPhoto(true);
                  }}
                >
                  Remove the photo
                </Button>
              </div>
            ) : null}
            <PhotoField
              cropHint="Fills the notice board."
              label={hasOldPhoto || photo !== undefined ? 'Choose another photo' : 'Add one photo'}
              accept="image/jpeg,image/png"
              hint={
                post.hasPhoto && removesPhoto && photo === undefined
                  ? 'The photo is removed when you save. Or pick another one here.'
                  : PHOTO_HINT
              }
              picked={photo}
              onPick={setPhoto}
              error={fieldError(error, 'photo')}
            />
          </div>
        </Sheet>
        <Sheet title="How it went out">
          <div className={styles.form}>
            <div>
              <Leaders
                items={[
                  ...readerRows(post),
                  { label: 'Important', value: post.isImportant ? 'Yes, emailed' : 'No' },
                ]}
              />
              <p className={styles.hint}>
                These were set when it was posted, and cannot be changed. Nobody is emailed or told
                again about an edit.
              </p>
            </div>
            <EndDate
              today={today ?? post.postedOn}
              was={post.endsOn}
              error={fieldError(error, 'endsOn')}
            />
            {endedByHand ? (
              <Note>
                An admin ended this post. Saving it with no end date, or with one of today or later,
                shows it again.
              </Note>
            ) : null}
            <Note>
              <b>Do not name residents.</b> Readers see “Edited” with the day, and the audit trail
              keeps who edited it.
            </Note>
            {warning === null ? null : <Warning>{warning}</Warning>}
            <Button busy={saving.isPending}>Save changes</Button>
          </div>
        </Sheet>
      </Sheets>
    </form>
  );
}
