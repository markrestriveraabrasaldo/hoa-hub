import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { Button } from '../../components/button.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { phoneText } from '../../lib/phone.ts';
import {
  changeHoaContact,
  type HoaContact,
  hoaContactQuery,
  OFFICE_DAYS,
  saysSomething,
} from './contact-api.ts';
import styles from './hoa-office.module.css';
import { Office } from './hoa-office.tsx';

const NOTHING: HoaContact = {
  phone: null,
  email: null,
  place: null,
  weekdays: null,
  saturday: null,
  sunday: null,
};
/** Hours to start from, for a day that gets them. */
const USUAL = {
  weekdays: { open: '08:00', close: '17:00' },
  saturday: { open: '08:00', close: '12:00' },
  sunday: { open: '08:00', close: '12:00' },
};
const FIELDS = [
  'phone',
  'email',
  'place',
  ...OFFICE_DAYS.flatMap(({ key }) => [key, `${key}.open`, `${key}.close`]),
];

/** Where an HOA Admin writes how residents reach the HOA. */
export function ContactDetailsPage() {
  const contact = useQuery(hoaContactQuery);
  return (
    <DeskPage title="Contact details" summary="Every resident of your HOA can see these.">
      <Loaded query={contact}>{(said) => <ContactForm saved={said ?? NOTHING} />}</Loaded>
    </DeskPage>
  );
}

function ContactForm({ saved }: { readonly saved: HoaContact }) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  // What is on the page now, also before it is saved.
  const [typed, setTyped] = useState(saved);
  const save = useMutation({
    mutationFn: changeHoaContact,
    onSuccess: async () => {
      sayDone('The contact details are saved. Residents see them now.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: hoaContactQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: ['audit-trail'] }),
      ]);
    },
  });
  const warning = generalError(save.error, FIELDS);

  return (
    <div className={styles.both}>
      <form
        className={styles.form}
        noValidate
        onChange={(event) => {
          const form = new FormData(event.currentTarget);
          const written = (name: string) => textOf(form, name).trim() || null;
          setTyped((before) => ({
            ...before,
            phone: written('phone')?.replaceAll(/[\s().-]/g, '') ?? null,
            email: written('email'),
            place: written('place'),
          }));
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          save.mutate({
            ...typed,
            phone: textOf(form, 'phone'),
            email: textOf(form, 'email'),
            place: textOf(form, 'place'),
          });
        }}
      >
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          autoComplete="off"
          placeholder="e.g. 0917 555 0100"
          defaultValue={phoneText(saved.phone ?? '')}
          hint="Use the number of the office, not your own."
          error={fieldError(save.error, 'phone')}
        />
        <TextField
          label="Email (optional)"
          name="email"
          type="email"
          autoComplete="off"
          placeholder="e.g. office@example.com"
          defaultValue={saved.email ?? ''}
          error={fieldError(save.error, 'email')}
        />
        <TextField
          label="Where the office is (optional)"
          name="place"
          type="text"
          autoComplete="off"
          placeholder="e.g. Clubhouse, ground floor"
          maxLength={200}
          defaultValue={saved.place ?? ''}
          error={fieldError(save.error, 'place')}
        />
        <fieldset className={styles.days}>
          <legend className={styles.label}>Office hours</legend>
          {OFFICE_DAYS.map(({ key, name }) => {
            const hours = typed[key];
            const wrong =
              fieldError(save.error, key) ??
              fieldError(save.error, `${key}.open`) ??
              fieldError(save.error, `${key}.close`);
            const set = (next: HoaContact[typeof key]) => {
              setTyped((before) => ({ ...before, [key]: next }));
            };
            return (
              <div key={key} className={styles.day}>
                <span className={styles.dayName}>{name}</span>
                <Button
                  kind="quiet"
                  label={hours === null ? `Add hours for ${name}` : `Closed on ${name}`}
                  onPress={() => {
                    set(hours === null ? USUAL[key] : null);
                  }}
                >
                  {hours === null ? 'Add hours' : 'Set to closed'}
                </Button>
                {hours === null ? (
                  <span className={styles.closed}>Closed</span>
                ) : (
                  <span className={styles.times}>
                    {(['open', 'close'] as const).map((side) => (
                      <Fragment key={side}>
                        {side === 'close' ? <span aria-hidden="true">to</span> : null}
                        <input
                          type="time"
                          aria-label={`${name}, ${side === 'open' ? 'opens' : 'closes'}`}
                          aria-invalid={wrong !== undefined}
                          value={hours[side]}
                          onChange={({ target }) => {
                            // Empty while one part of it is typed.
                            if (target.value !== '') {
                              set({ ...hours, [side]: target.value });
                            }
                          }}
                        />
                      </Fragment>
                    ))}
                  </span>
                )}
                {wrong === undefined ? null : (
                  <p role="alert" className={styles.error}>
                    {wrong}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button busy={save.isPending}>Save</Button>
      </form>
      <section aria-label="What residents see" className={styles.preview}>
        <h2 className={styles.label}>What residents see</h2>
        {saysSomething(typed) ? (
          <Office contact={typed} />
        ) : (
          <p>Nothing yet. This shows up on their Account page once you fill it in.</p>
        )}
      </section>
    </div>
  );
}
