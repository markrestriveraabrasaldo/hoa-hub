import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Arrow } from '../../components/arrow.tsx';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { isSearching, SearchPicker } from '../../components/search-picker.tsx';
import { Warning } from '../../components/slip.tsx';
import { type IconName, TabIcon } from '../../components/tab-icon.tsx';
import { fieldError, generalError } from '../../lib/form.ts';
import {
  AREAS_KEY,
  createPhase,
  deleteArea,
  linkHoa,
  type Phase,
  unlinkHoa,
  type Village,
} from './area-api.ts';
import styles from './area.module.css';
import authStyles from './auth.module.css';
import { DeleteQuestion } from './delete-unused.tsx';
import { type HoaChoice, searchHoas } from './hoa-api.ts';
import { FormButtons, NewArea } from './new-area.tsx';

/** The one form that is open. It takes the place of the actions. */
type Form = 'phase' | 'link' | 'unlink' | 'delete' | null;

/** A village that was pressed: who owns it, its phases, and all that can be done with it. */
export function OpenVillage({
  village,
  onPhase,
  onGone,
}: {
  readonly village: Village;
  readonly onPhase: (phaseId: number) => void;
  readonly onGone: () => void;
}) {
  const [form, setForm] = useState<Form>(null);
  const { id, name, estate, hoa, phases } = village;
  const isLinkedByPhase = phases.some((phase) => phase.hoa !== null);
  const close = (): void => {
    setForm(null);
  };

  return (
    <>
      <Head kicker={estate?.name ?? 'No estate'} name={name} />
      {isLinkedByPhase ? (
        <OwnerCard icon="house" title="Linked by phase" line="Each phase has its own HOA." />
      ) : (
        <OwnedBy hoa={hoa} what="village" />
      )}
      {form === 'phase' ? (
        <NewArea
          label="Phase name"
          placeholder="e.g. Phase 1"
          hint={
            hoa !== null && phases.length === 0
              ? `Lots that are already in ${name} will each need a phase, picked by an admin of ${hoa.name}.`
              : undefined
          }
          yes="Create phase"
          save={(input) => createPhase({ villageId: id, name: input.name })}
          onDone={close}
        />
      ) : null}
      <AreaForm area={{ id, name, hoa }} form={form} onClose={close} onGone={onGone} />
      {form === null ? (
        <>
          {/* With one phase linked, the village can no longer go to an HOA as a whole. */}
          {hoa === null && !isLinkedByPhase ? <LinkButton name={name} setForm={setForm} /> : null}
          <h3 className={styles.label}>Phases</h3>
          <div className={styles.phases}>
            {phases.length === 0 ? null : (
              <ul aria-label={`Phases of ${name}`} className={styles.list}>
                {phases.map((phase) => (
                  <li key={phase.id}>
                    {hoa === null ? (
                      <button
                        type="button"
                        className={styles.phase}
                        onClick={() => {
                          onPhase(phase.id);
                        }}
                      >
                        <span>{phase.name}</span>{' '}
                        <span className={phase.hoa === null ? styles.needs : styles.quiet}>
                          {phase.hoa?.name ?? 'No HOA'}
                        </span>
                      </button>
                    ) : (
                      // The HOA of the village owns it too, so there is nothing to do with it.
                      <span className={styles.phase}>{phase.name}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              aria-label={`Add phase to ${name}`}
              className={`${styles.phase} ${styles.add}`}
              onClick={() => {
                setForm('phase');
              }}
            >
              + Add phase
            </button>
          </div>
          <LastAction
            name={name}
            isLinked={hoa !== null}
            canDelete={hoa === null && phases.length === 0}
            setForm={setForm}
          />
        </>
      ) : null}
    </>
  );
}

/** A phase that was pressed in a village that is not linked as a whole. */
export function OpenPhase({
  phase,
  village,
  onBack,
}: {
  readonly phase: Phase;
  readonly village: Village;
  readonly onBack: () => void;
}) {
  const [form, setForm] = useState<Form>(null);
  return (
    <>
      <div className={styles.back}>
        <Button kind="secondary" onPress={onBack}>
          <Arrow points="back" />
          <span>Back to {village.name}</span>
        </Button>
      </div>
      <Head kicker={village.name} name={phase.name} />
      <OwnedBy hoa={phase.hoa} what="phase" />
      <AreaForm
        area={phase}
        fullName={`${phase.name} of ${village.name}`}
        form={form}
        onClose={() => {
          setForm(null);
        }}
        onGone={onBack}
      />
      {form === null ? (
        <>
          {phase.hoa === null ? <LinkButton name={phase.name} setForm={setForm} /> : null}
          <LastAction
            name={phase.name}
            fullName={`${phase.name} of ${village.name}`}
            isLinked={phase.hoa !== null}
            canDelete={phase.hoa === null}
            setForm={setForm}
          />
        </>
      ) : null}
    </>
  );
}

function Head({ kicker, name }: { readonly kicker: string; readonly name: string }) {
  return (
    <div>
      <p className={styles.label}>{kicker}</p>
      <h2 className={styles.name}>{name}</h2>
    </div>
  );
}

function OwnedBy({
  hoa,
  what,
}: {
  readonly hoa: Village['hoa'];
  readonly what: 'village' | 'phase';
}) {
  return hoa === null ? (
    <OwnerCard icon="link" title="No HOA yet" line="Link the HOA that looks after it." />
  ) : (
    <OwnerCard icon="house" title={hoa.name} line={`Owns this ${what}.`} />
  );
}

function OwnerCard({
  icon,
  title,
  line,
}: {
  readonly icon: 'house' | 'link';
  readonly title: string;
  readonly line: string;
}) {
  return (
    <div className={styles.owner}>
      <Badge icon={icon} />
      <p>
        <strong>{title}</strong>
        <span>{line}</span>
      </p>
    </div>
  );
}

/** A house for an area with an HOA. A link, in blue, for one that still needs it. */
export function Badge({ icon }: { readonly icon: 'house' | 'link' }) {
  return (
    <span className={icon === 'link' ? `${styles.badge} ${styles.open}` : styles.badge}>
      <TabIcon name={icon} />
    </span>
  );
}

function LinkButton({
  name,
  setForm,
}: {
  readonly name: string;
  readonly setForm: (form: Form) => void;
}) {
  return (
    <Button
      label={`Link HOA, ${name}`}
      onPress={() => {
        setForm('link');
      }}
    >
      Link HOA
    </Button>
  );
}

/** Unlink or delete, last and with a few words on what it does. An area never has both. */
function LastAction({
  name,
  fullName = name,
  isLinked,
  canDelete,
  setForm,
}: {
  readonly name: string;
  readonly fullName?: string;
  readonly isLinked: boolean;
  readonly canDelete: boolean;
  readonly setForm: (form: Form) => void;
}) {
  if (isLinked) {
    return (
      <ActionRow
        icon="link"
        label={`Unlink HOA, ${name}`}
        title="Unlink HOA"
        line="Its lots stay, without a village or phase."
        onPress={() => {
          setForm('unlink');
        }}
      />
    );
  }
  return canDelete ? (
    <ActionRow
      icon="trash"
      label={`Delete ${fullName}`}
      title={`Delete ${name}`}
      line="Only while nothing uses it."
      onPress={() => {
        setForm('delete');
      }}
    />
  ) : null;
}

function ActionRow({
  icon,
  label,
  title,
  line,
  onPress,
}: {
  readonly icon: IconName;
  readonly label: string;
  readonly title: string;
  readonly line: string;
  readonly onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={icon === 'trash' ? `${styles.action} ${styles.danger}` : styles.action}
      onClick={onPress}
    >
      <TabIcon name={icon} />
      <span className={styles.words}>
        <strong>{title}</strong>
        <span>{line}</span>
      </span>
      <Arrow points="on" />
    </button>
  );
}

/** Links, unlinks or deletes one village or phase. */
function AreaForm({
  area,
  fullName = area.name,
  form,
  onClose,
  onGone,
}: {
  readonly area: Phase;
  readonly fullName?: string;
  readonly form: Form;
  readonly onClose: () => void;
  readonly onGone: () => void;
}): ReactNode {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const finish = async (text: string): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
    await queryClient.invalidateQueries({ queryKey: ['hoas'] });
    sayDone(text);
    onClose();
  };
  const [picked, setPicked] = useState<HoaChoice | null>(null);
  const link = useMutation({
    mutationFn: linkHoa,
    onSuccess: () => finish(`${area.name} belongs to ${picked?.name ?? 'the HOA'} now.`),
  });
  const unlink = useMutation({
    mutationFn: unlinkHoa,
    onSuccess: () => finish(`${area.name} belongs to no HOA now.`),
  });

  if (form === 'delete') {
    return (
      <DeleteQuestion
        name={fullName}
        remove={() => deleteArea(area.id)}
        onGone={onGone}
        onCancel={onClose}
      />
    );
  }
  if (form === 'unlink' && area.hoa !== null) {
    const warning = generalError(unlink.error, []);
    return (
      <>
        <AskFirst
          question={`Unlink ${area.hoa.name} from ${area.name}? Its lots here will have no village or phase until the HOA has one for them again.`}
          yes="Unlink"
          busy={unlink.isPending}
          onYes={() => {
            unlink.mutate(area.id);
          }}
          onNo={onClose}
        />
        {warning === null ? null : <Warning>{warning}</Warning>}
      </>
    );
  }
  if (form !== 'link') {
    return null;
  }
  const warning = generalError(link.error, ['hoaId']);
  return (
    <form
      className={authStyles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSearching()) {
          link.mutate({ areaId: area.id, hoaId: picked?.id });
        }
      }}
    >
      <SearchPicker
        searchLabel="Find the HOA"
        placeholder="HOA name"
        hint="It is not listed? Create it under HOAs first."
        legend={`HOA that owns ${area.name}`}
        name="hoaId"
        nouns={['HOA', 'HOAs']}
        queryKey={['hoas', 'search']}
        find={searchHoas}
        picked={picked}
        onPick={setPicked}
        error={fieldError(link.error, 'hoaId')}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
      <FormButtons yes="Link HOA" busy={link.isPending} onCancel={onClose} />
    </form>
  );
}
