import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import { AREAS_KEY } from './area-api.ts';

/** Opens the question. Shown only for what can be deleted. */
export function DeleteButton({
  name,
  kind = 'destructive',
  onPress,
}: {
  readonly name: string;
  /** `quiet` among other quiet buttons. It asks before it deletes. */
  readonly kind?: 'destructive' | 'quiet';
  readonly onPress: () => void;
}) {
  return (
    <Button kind={kind} label={`Delete ${name}`} onPress={onPress}>
      Delete
    </Button>
  );
}

interface DeleteQuestionProps {
  readonly name: string;
  /** What else goes with it, as a sentence. */
  readonly also?: string;
  readonly remove: () => Promise<void>;
  /** Runs once it is gone, before the lists load again. */
  readonly onGone: () => void | Promise<void>;
  readonly onCancel: () => void;
}

/** Asks before an estate, a village, a phase or an HOA that nobody uses yet is deleted. */
export function DeleteQuestion({ name, also = '', remove, onGone, onCancel }: DeleteQuestionProps) {
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const deletion = useMutation({
    mutationFn: remove,
    onSuccess: async () => {
      sayDone(`${name} is deleted.`);
      await onGone();
      await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
      await queryClient.invalidateQueries({ queryKey: ['hoas'] });
    },
  });
  const warning = generalError(deletion.error, []);

  return (
    <>
      <AskFirst
        question={`Delete ${name}?${also === '' ? '' : ` ${also}`} This cannot be undone.`}
        yes="Delete"
        busy={deletion.isPending}
        onYes={() => {
          deletion.mutate();
        }}
        onNo={onCancel}
      />
      {warning === null ? null : <Warning>{warning}</Warning>}
    </>
  );
}
