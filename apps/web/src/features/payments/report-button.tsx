import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import styles from './payments.module.css';
import { fetchPaymentReport } from './payments-api.ts';

const KEPT_FOR_MS = 10_000;

/** Saves the HOA's payments and balances as a file for a spreadsheet. */
export function ReportButton() {
  const download = useMutation({ mutationFn: fetchPaymentReport, onSuccess: saveAsFile });
  const warning = generalError(download.error, []);
  return (
    <div className={styles.headAction}>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button
        kind="secondary"
        busy={download.isPending}
        onPress={() => {
          download.mutate();
        }}
      >
        Download CSV
      </Button>
    </div>
  );
}

function saveAsFile(file: Blob): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'payments.csv';
  link.click();
  // Safari starts the download a moment later.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, KEPT_FOR_MS);
}
