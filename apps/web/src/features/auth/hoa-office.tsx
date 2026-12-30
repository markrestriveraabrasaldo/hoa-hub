import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { Drawer } from '../../components/drawer.tsx';
import { Group } from '../../components/group.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Leaders, Row, RowButton, Rows } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { clockText } from '../../lib/calendar.ts';
import { phoneText } from '../../lib/phone.ts';
import account from './account.module.css';
import {
  type HoaContact,
  hoaContactQuery,
  type Hours,
  OFFICE_DAYS,
  saysSomething,
} from './contact-api.ts';
import styles from './hoa-office.module.css';

/** Opens how to reach the HOA. Not there while the HOA has not said it. */
export function OfficeRow({
  title,
  isOpen,
  onOpen,
}: {
  /** What someone who needs it asks. */
  readonly title: string;
  readonly isOpen: boolean;
  readonly onOpen: (button: HTMLButtonElement) => void;
}) {
  const contact = useQuery(hoaContactQuery);
  if (contact.data === undefined && !contact.isError) {
    return null;
  }
  return (
    <Loaded query={contact}>
      {(said) =>
        saysSomething(said) ? (
          <Group title={title}>
            <Rows label={title}>
              <Row
                title="HOA office"
                line={
                  said.weekdays === null
                    ? 'How to reach your HOA'
                    : `Mon to Fri, ${hoursText(said.weekdays)}`
                }
                start={
                  <span className={account.badge}>
                    <TabIcon name="phone" />
                  </span>
                }
                isPicked={isOpen}
                end={
                  <RowButton
                    label="Open the details of the HOA office"
                    isOpen={isOpen}
                    onPress={onOpen}
                  />
                }
              />
            </Rows>
          </Group>
        ) : null
      }
    </Loaded>
  );
}

export function OfficeDrawer({ onClose }: { readonly onClose: () => void }) {
  const { data: said } = useQuery(hoaContactQuery);
  return (
    <Drawer label="HOA office" onClose={onClose}>
      {saysSomething(said) ? <Office contact={said} /> : null}
    </Drawer>
  );
}

/** Everything the HOA has said about how to reach it, and nothing about what it has not. */
export function Office({ contact }: { readonly contact: HoaContact }) {
  const { phone, email, place } = contact;
  const isEverOpen = OFFICE_DAYS.some(({ key }) => contact[key] !== null);
  return (
    <div className={styles.office}>
      <h2 className={styles.title}>HOA office</h2>
      {phone === null ? null : (
        <Way way="Call" icon="phone" href={`tel:${phone}`} shown={phoneText(phone)} what="number" />
      )}
      {email === null ? null : (
        <Way way="Email" icon="mail" href={`mailto:${email}`} shown={email} what="email address" />
      )}
      {isEverOpen ? (
        <section aria-label="Office hours">
          <h3 className={styles.label}>Office hours</h3>
          <Leaders
            items={OFFICE_DAYS.map(({ key, name }) => ({
              label: name,
              value: hoursText(contact[key]),
            }))}
          />
        </section>
      ) : null}
      {place === null ? null : (
        <section aria-label="Where">
          <h3 className={styles.label}>Where</h3>
          <p className={styles.place}>{place}</p>
        </section>
      )}
    </div>
  );
}

/**
 * One way to reach them. The big part opens the phone's own app for it, and
 * Copy is for a computer that has none.
 */
function Way({
  way,
  icon,
  href,
  shown,
  what,
}: {
  readonly way: string;
  readonly icon: 'phone' | 'mail';
  readonly href: string;
  readonly shown: string;
  /** What Copy copies. */
  readonly what: string;
}) {
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(shown) });
  return (
    <div className={styles.way}>
      <a href={href} className={styles.reach}>
        <TabIcon name={icon} />
        <span>
          <span className={styles.verb}>{way}</span> <b>{shown}</b>
        </span>
      </a>
      <Button
        kind="secondary"
        label={`Copy the ${what}`}
        busy={copy.isPending}
        onPress={() => {
          copy.mutate();
        }}
      >
        Copy
      </Button>
      {copy.isSuccess ? <Confirmation>{`The ${what} is copied.`}</Confirmation> : null}
      {copy.isError ? (
        <Warning>{`The ${what} could not be copied. Select it and copy it yourself.`}</Warning>
      ) : null}
    </div>
  );
}

function hoursText(hours: Hours): string {
  return hours === null ? 'Closed' : `${clockText(hours.open)} to ${clockText(hours.close)}`;
}
