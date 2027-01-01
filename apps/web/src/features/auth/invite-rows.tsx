import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { Row, Rows, Stamp } from '../../components/rows.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import type { InviteRole, OpenInvite } from './invite-api.ts';

export const ROLE_NAMES: Readonly<Record<InviteRole, string>> = {
  hoa_admin: 'HOA Admin',
  estate_admin: 'Estate Admin',
  security: 'Security',
};

const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });

/** How an invite stands, whoever it is for. */
type InviteState = Pick<OpenInvite, 'emailSent' | 'expired' | 'expiresAt'>;

interface InviteRowsProps {
  readonly invites: readonly OpenInvite[];
  /** Inviting the same person again is how an invite is sent again. */
  readonly sendAgain: (invite: { email: string; role: InviteRole }) => Promise<void>;
  /** The cached list to load again afterwards. */
  readonly listKey: readonly string[];
}

/** The invites nobody has accepted yet, each with a way to send it again. */
export function InviteRows({ invites, sendAgain, listKey }: InviteRowsProps) {
  const queryClient = useQueryClient();
  const again = useMutation({
    mutationFn: sendAgain,
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
  const warning = generalError(again.error, []);

  return (
    <>
      <Rows label="Open invites">
        {invites.map((invite) => (
          <Row
            key={invite.id}
            title={invite.email}
            line={`${ROLE_NAMES[invite.role]} · ${stateOf(invite)}`}
            end={
              <>
                <Stamp kind={isWaiting(invite) ? 'waiting' : 'problem'}>{wordFor(invite)}</Stamp>
                <Button
                  kind="secondary"
                  busy={again.isPending}
                  onPress={() => {
                    again.mutate({ email: invite.email, role: invite.role });
                  }}
                >
                  Send again
                </Button>
              </>
            }
          />
        ))}
      </Rows>
      {warning === null ? null : <Warning>{warning}</Warning>}
      {again.isSuccess ? (
        <Confirmation>
          We sent a new invite to {again.variables.email}. The older link no longer works.
        </Confirmation>
      ) : null}
    </>
  );
}

export function isWaiting(invite: InviteState): boolean {
  return invite.emailSent && !invite.expired;
}

export function wordFor(invite: InviteState): string {
  if (!invite.emailSent) {
    return 'Not sent';
  }
  return invite.expired ? 'Expired' : 'Invited';
}

export function stateOf(invite: InviteState): string {
  if (!invite.emailSent) {
    return 'the email could not be sent';
  }
  return `${invite.expired ? 'expired' : 'expires'} ${DAY.format(invite.expiresAt)}`;
}
