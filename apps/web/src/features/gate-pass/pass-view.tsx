import type { ReactNode } from 'react';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Row, RowButton, RowLink, Rows } from '../../components/rows.tsx';
import { ActionArea } from '../../components/screen.tsx';
import { type IconName, TabIcon } from '../../components/tab-icon.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { visitorLink } from '../../lib/link-token.ts';
import { lastVisitText, visitedStatusOf } from './pass-words.ts';
import type { PassDetails } from './passes-api.ts';
import styles from './passes.module.css';
import { ShareLink } from './share-link.tsx';
import { Ticket } from './ticket.tsx';
import { ChangeVisit, VisitFacts } from './visit-sheet.tsx';

interface PassViewProps {
  readonly pass: PassDetails;
  /** It was made a moment ago. */
  readonly isNew: boolean;
  /** What to know about it first, such as why an admin rejected it. */
  readonly children: ReactNode;
}

/** The ticket, and under it a line for each thing that can be opened. */
export function PassView({ pass, isNew, children }: PassViewProps) {
  const opened = useOpened<'visit' | 'change'>();
  const link = pass.linkToken === null ? null : visitorLink(pass.linkToken);
  const canChange = pass.changes !== 'none';
  const changeTitle = pass.changes === 'people' ? 'Add people' : 'Change or cancel';

  return (
    <WithDrawer
      beside={
        opened.item === 'visit' ? (
          <Drawer label="The visit" onClose={opened.close}>
            <VisitFacts pass={pass} />
          </Drawer>
        ) : opened.item === 'change' && canChange ? (
          <Drawer label={changeTitle} onClose={opened.close}>
            <ChangeVisit pass={pass} onDone={opened.close} />
          </Drawer>
        ) : (
          <DrawerHint>
            {canChange
              ? 'Press a line under the ticket to see the visit, or to change it.'
              : 'Press The visit to see what happened at the gates.'}
          </DrawerHint>
        )
      }
    >
      {children}
      <Ticket pass={pass} link={link} stamp={visitedStatusOf(pass)} isNew={isNew} />
      <div className={styles.menu}>
        <Rows label="More about this pass">
          <Row
            title="The visit"
            start={<Badge icon="gate" />}
            line={visitLine(pass)}
            isPicked={opened.item === 'visit'}
            end={
              <RowButton
                label="The visit"
                isOpen={opened.item === 'visit'}
                onPress={(button) => {
                  opened.show('visit', button);
                }}
              />
            }
          />
          {link === null ? null : (
            <Row
              title="See what the visitor sees"
              start={<Badge icon="eye" />}
              line="The page behind the link"
              end={<RowLink to={link} label="See what the visitor sees" inNewTab />}
            />
          )}
          {canChange ? (
            <Row
              title={changeTitle}
              start={<Badge icon="pass" />}
              line={
                pass.changes === 'people'
                  ? 'Everything else stays after check-in'
                  : 'The time, the number of people'
              }
              isPicked={opened.item === 'change'}
              end={
                <RowButton
                  label={changeTitle}
                  isOpen={opened.item === 'change'}
                  onPress={(button) => {
                    opened.show('change', button);
                  }}
                />
              }
            />
          ) : null}
        </Rows>
      </div>
      {link === null ? null : (
        <ActionArea>
          <ShareLink pass={pass} link={link} />
        </ActionArea>
      )}
    </WithDrawer>
  );
}

function visitLine(pass: PassDetails): string {
  const visited = lastVisitText(pass, pass.timeZone);
  if (visited !== null) {
    return visited;
  }
  if (pass.status === 'active') {
    return 'Not at the gate yet';
  }
  return pass.status === 'waiting_approval' ? 'Not approved yet' : 'Nobody came in with it';
}

function Badge({ icon }: { readonly icon: IconName }) {
  return (
    <span className={styles.badge}>
      <TabIcon name={icon} />
    </span>
  );
}
