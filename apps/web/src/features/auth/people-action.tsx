import { useMutation, type UseMutationResult, useQueryClient } from '@tanstack/react-query';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import {
  changeResidency,
  eraseMember,
  type MemberInList,
  removeMember,
  type Residency,
} from './member-api.ts';

/** Every list of people. Someone who is removed leaves one and enters another. */
export const PEOPLE_KEY = ['members'];

/** What an admin can do to someone in their HOA. */
export type PeopleAction = { readonly person: MemberInList } & (
  { readonly kind: 'remove' | 'erase' } | { readonly kind: 'change'; readonly residency: Residency }
);

export type PeopleActions = UseMutationResult<void, Error, PeopleAction>;

/**
 * One for the whole page, not one for each list. The next action then clears
 * what the page said about the last, so an erased name does not stay on screen.
 */
export function usePeopleActions(): PeopleActions {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: act,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PEOPLE_KEY }),
  });
}

function act(action: PeopleAction): Promise<void> {
  if (action.kind === 'change') {
    return changeResidency({ member: action.person, residency: action.residency });
  }
  return action.kind === 'remove' ? removeMember(action.person) : eraseMember(action.person);
}

/** How the last action went. In the drawer while one is open, which covers the page on a phone. */
export function PeopleActionResult({ actions }: { readonly actions: PeopleActions }) {
  const warning = generalError(actions.error, []);
  if (warning !== null) {
    return <Warning>{warning}</Warning>;
  }
  return actions.isSuccess ? <Confirmation>{doneText(actions.variables)}</Confirmation> : null;
}

function doneText(action: PeopleAction): string {
  if (action.kind === 'change') {
    return `${action.person.name} is now marked as ${action.residency}.`;
  }
  return action.kind === 'remove'
    ? `${action.person.name} is removed and signed out everywhere.`
    : 'The name, email and phone are erased.';
}
