import type { ReactNode } from 'react';
import { ButtonLink } from '../../components/button.tsx';
import { Drawer, DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Row, RowButton, RowLink, Rows } from '../../components/rows.tsx';
import { ActionArea } from '../../components/screen.tsx';
import { type IconName, TabIcon } from '../../components/tab-icon.tsx';
import { useOpened } from '../../hooks/use-opened.ts';
import { visitorLink } from '../../lib/link-token.ts';
import { canUseAgain, lastVisitText, visitedStatusOf } from './pass-words.ts';
import type { PassDetails } from './passes-api.ts';
import styles from './passes.module.css';
import { ShareLink } from './share-link.tsx';
import { DaysTheyCame, PauseOrStop } from './staff-sheet.tsx';
import { Ticket } from './ticket.tsx';
import { ChangeVisit, VisitFacts } from './visit-sheet.tsx';

interface PassViewProps {
  readonly pass: PassDetails;
  /** It was made a moment ago. */
  readonly isNew: boolean;
  /** Where the form for a new pass is that starts from this one. Left out for an admin. */
  readonly again?: string;
  /** What to know about it first, such as why an admin rejected it. */
  readonly children: ReactNode;
}

/** The ticket, and under it a line for each thing that can be opened. */
export function PassView({ pass, isNew, again, children }: PassViewProps) {
  const opened = useOpened<'visit' | 'change'>();
  const link = pass.linkToken === null ? null : visitorLink(pass.linkToken);
  const canChange = pass.changes !== 'none';
  const isStaff = pass.type === 'staff';
  const visitTitle = isStaff ? 'Days they came' : 'The visit';
  const change = CHANGES[changeOf(pass)];

  return (
    <WithDrawer
      beside={
        opened.item === 'visit' ? (
          <Drawer label={visitTitle} onClose={opened.close}>
            {isStaff ? <DaysTheyCame pass={pass} /> : <VisitFacts pass={pass} />}
          </Drawer>
        ) : opened.item === 'change' && canChange ? (
          <Drawer label={change.title} onClose={opened.close}>
            {isStaff ? (
              <PauseOrStop pass={pass} onDone={opened.close} />
            ) : (
              <ChangeVisit pass={pass} onDone={opened.close} />
            )}
          </Drawer>
        ) : (
          <DrawerHint>
            {canChange
              ? isStaff
                ? 'Press a line under the ticket to see the days they came, or to pause or stop it.'
                : 'Press a line under the ticket to see the visit, or to change it.'
              : `Press ${visitTitle} to see what happened at the gates.`}
          </DrawerHint>
        )
      }
    >
      {children}
      <Ticket pass={pass} link={link} stamp={visitedStatusOf(pass)} isNew={isNew} />
      <div className={styles.menu}>
        <Rows label="More about this pass">
          <Row
            title={visitTitle}
            start={<Badge icon="gate" />}
            line={visitLine(pass)}
            isPicked={opened.item === 'visit'}
            end={
              <RowButton
                label={visitTitle}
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
              title={change.title}
              start={<Badge icon="pass" />}
              line={change.line}
              isPicked={opened.item === 'change'}
              end={
                <RowButton
                  label={change.title}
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
      {again !== undefined && canUseAgain(pass) ? (
        <ActionArea>
          <ButtonLink to={again}>Use again</ButtonLink>
          <p className={styles.helper}>Makes a new pass with the same details. You pick the day.</p>
        </ActionArea>
      ) : link === null ? null : (
        <ActionArea>
          <ShareLink pass={pass} link={link} />
        </ActionArea>
      )}
    </WithDrawer>
  );
}

/** What can be done with a pass, as the line under its ticket. */
const CHANGES = {
  all: { title: 'Change or cancel', line: 'The time, the number of people' },
  people: { title: 'Add people', line: 'Everything else stays after check-in' },
  pause_or_stop: { title: 'Pause or stop', line: 'While they are away, or for good' },
  stop: { title: 'Stop this pass', line: 'When they no longer work there' },
};

function changeOf({ changes, status }: PassDetails): keyof typeof CHANGES {
  if (changes === 'none') {
    return 'all';
  }
  // There is nothing to pause before it is approved.
  return changes === 'pause_or_stop' && status !== 'active' ? 'stop' : changes;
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
