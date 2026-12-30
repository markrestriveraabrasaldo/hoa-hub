import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Columns, Paper, Screen } from '../../components/screen.tsx';
import { Warning } from '../../components/slip.tsx';
import { PaymentForm } from './payment-form.tsx';
import styles from './payments.module.css';
import {
  editPayment,
  fetchPayment,
  fetchPaymentPage,
  type Payment,
  type PaymentPage,
  submitPayment,
} from './payments-api.ts';

const pathOf = (id: number): string => `/bills/payments/${String(id)}`;

function usePaymentPage() {
  return useQuery({
    queryKey: ['payment-page'],
    queryFn: ({ signal }) => fetchPaymentPage(signal),
  });
}

/** Where to pay, and the form to say what was paid. */
export function PayPage() {
  const about = usePaymentPage();
  return (
    <Screen
      title="Submit payment"
      kicker={about.data?.lot.name}
      back={{ to: '/bills', name: 'bills' }}
    >
      <Loaded query={about}>
        {(loaded) =>
          loaded.paymentDetails === null ? (
            <Warning>Your HOA hasn’t set up payments yet. Ask your HOA Admin.</Warning>
          ) : (
            <Columns
              first={<WhereToPay hoaName={loaded.hoaName} details={loaded.paymentDetails} />}
            >
              <Paper>
                <NewPayment about={loaded} />
              </Paper>
            </Columns>
          )
        }
      </Loaded>
    </Screen>
  );
}

function WhereToPay({ hoaName, details }: { readonly hoaName: string; readonly details: string }) {
  return (
    <Sheet title={`1. Pay ${hoaName} outside the app`}>
      <p className={styles.details}>{details}</p>
    </Sheet>
  );
}

function NewPayment({ about }: { readonly about: PaymentPage }) {
  const navigate = useNavigate();
  // The same for every try with this form, so a second tap or a retry saves nothing twice.
  const [submissionKey] = useState(() => crypto.randomUUID());
  return (
    <PaymentForm
      about={about}
      sendWord="Send for review"
      send={async (form) => {
        form.set('submissionKey', submissionKey);
        const { id } = await submitPayment(about.lot.id, form);
        await navigate(pathOf(id), { replace: true });
      }}
    />
  );
}

/** Changes a payment that still waits for review. */
export function EditPaymentPage() {
  const { id = '' } = useParams();
  const about = usePaymentPage();
  const payment = useQuery({
    queryKey: ['payments', id],
    queryFn: ({ signal }) => fetchPayment(id, signal),
  });
  return (
    <Screen
      title="Edit payment"
      kicker={about.data?.lot.name}
      back={{ to: `/bills/payments/${id}`, name: 'the payment' }}
    >
      <Loaded query={payment}>
        {(old) => (
          <Loaded query={about}>
            {(loaded) => (
              <Paper>
                <OldPayment about={loaded} payment={old} />
              </Paper>
            )}
          </Loaded>
        )}
      </Loaded>
    </Screen>
  );
}

function OldPayment({
  about,
  payment,
}: {
  readonly about: PaymentPage;
  readonly payment: Payment;
}) {
  const navigate = useNavigate();
  // What the form was filled in from. A newer one that loads later was not seen by the member.
  const [shown] = useState(payment);
  if (shown.status !== 'pending') {
    return <Warning>This payment is no longer waiting for review, so it can’t be changed.</Warning>;
  }
  return (
    <PaymentForm
      about={about}
      payment={shown}
      sendWord="Save changes"
      send={async (form) => {
        form.set('version', String(shown.version));
        await editPayment(shown.id, form);
        await navigate(pathOf(shown.id), { replace: true });
      }}
    />
  );
}
