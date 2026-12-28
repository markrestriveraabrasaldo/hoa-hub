import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';

interface ReceiptButtonProps {
  /** Asks for the link, which works for a minute. */
  readonly load: () => Promise<string>;
  /** Says which receipt, where a page has more than one. */
  readonly label?: string;
  readonly children: string;
}

/** Downloads a receipt. The link is asked for when it is pressed, never before. */
export function ReceiptButton({ load, label, children }: ReceiptButtonProps) {
  const download = useMutation({
    mutationFn: load,
    onSuccess: (url) => {
      globalThis.location.assign(url);
    },
  });
  const warning = generalError(download.error, []);
  return (
    <>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button
        kind="secondary"
        busy={download.isPending}
        {...(label === undefined ? {} : { label })}
        onPress={() => {
          download.mutate();
        }}
      >
        {children}
      </Button>
    </>
  );
}
