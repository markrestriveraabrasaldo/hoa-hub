import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/button.tsx';
import { Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import styles from './payments.module.css';
import { askForCredit, type LotBills } from './payments-api.ts';
import { useMoneyRefresh } from './use-money-refresh.ts';

/** Lets a member ask for the credit of their lot. Nothing is shown when there is none. */
export function CreditBack({ bills }: { readonly bills: LotBills }) {
  const ask = useMutation({ mutationFn: askForCredit, onSettled: useMoneyRefresh() });
  const warning = generalError(ask.error, []);

  if (bills.refundRequested) {
    return (
      <p className={styles.helper}>
        You asked for your credit back. Your HOA Admin will send it outside the app.
      </p>
    );
  }
  if (bills.credit === 0) {
    return null;
  }
  return (
    <>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button
        kind="secondary"
        busy={ask.isPending}
        onPress={() => {
          ask.mutate(bills.lot.id);
        }}
      >
        Ask for my credit back
      </Button>
    </>
  );
}
