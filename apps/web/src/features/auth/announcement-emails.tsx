import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Group } from '../../components/group.tsx';
import { Row, Rows } from '../../components/rows.tsx';
import { Warning } from '../../components/slip.tsx';
import { Switch } from '../../components/switch.tsx';
import { TabIcon } from '../../components/tab-icon.tsx';
import { apiGet, apiPut } from '../../lib/api-client.ts';
import { generalError } from '../../lib/form.ts';
import styles from './account.module.css';

/** Whether the signed-in person gets the emails of Important announcements. Nobody else is shown this. */
const emailChoiceQuery = queryOptions({
  queryKey: ['announcement-emails'],
  queryFn: ({ signal }) => apiGet('announcements/emails', z.object({ isOn: z.boolean() }), signal),
});

/**
 * The person's own choice about the emails of Important announcements
 * (add-announcements, "Stopping the emails"). The link in such an email can
 * only stop them. Here they can be turned on again.
 */
export function AnnouncementEmails() {
  const queryClient = useQueryClient();
  const choice = useQuery(emailChoiceQuery);
  const change = useMutation({
    mutationFn: (isOn: boolean) => apiPut('announcements/emails', { isOn }),
    onSuccess: (_, isOn) => {
      queryClient.setQueryData(emailChoiceQuery.queryKey, { isOn });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: emailChoiceQuery.queryKey }),
  });
  const warning = generalError(change.error, []);
  if (choice.data === undefined) {
    // The page does not wait for it, and says nothing about it when it cannot be loaded.
    return null;
  }
  const { isOn } = choice.data;
  return (
    <Group title="Emails">
      <Rows label="Emails">
        <Row
          title="Important announcements"
          line={
            isOn
              ? 'Emailed to you when your HOA marks one Important'
              : 'Not emailed. You still see them in the app.'
          }
          start={
            <span className={isOn ? styles.badge : `${styles.badge} ${styles.empty}`}>
              <TabIcon name="mail" />
            </span>
          }
          end={
            <Switch
              label="Emails about Important announcements"
              isOn={isOn}
              busy={change.isPending}
              onSwitch={() => {
                change.mutate(!isOn);
              }}
            />
          }
        />
      </Rows>
      {warning === null ? null : <Warning>{warning}</Warning>}
    </Group>
  );
}
