import { AskFirst } from '../../components/ask-first.tsx';

interface EraseQuestionProps {
  readonly name: string;
  readonly busy: boolean;
  readonly onYes: () => void;
  readonly onNo: () => void;
}

/** Asks before a removed person's details are erased. */
export function EraseQuestion({ name, busy, onYes, onNo }: EraseQuestionProps) {
  return (
    <AskFirst
      question={`Erase the name, email and phone of ${name}? This cannot be undone.`}
      yes="Erase"
      busy={busy}
      onYes={onYes}
      onNo={onNo}
    />
  );
}
