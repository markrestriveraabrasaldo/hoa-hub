import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AskFirst } from '../../components/ask-first.tsx';
import { Button } from '../../components/button.tsx';
import { Sheet } from '../../components/desk.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Confirmation, Warning } from '../../components/slip.tsx';
import { generalError } from '../../lib/form.ts';
import styles from './auth.module.css';
import { fetchJoinLink, replaceJoinLink } from './member-api.ts';

const JOIN_LINK_KEY = ['join-link'];

/** The link residents sign up through, to pass on or to replace when it has leaked. */
export function JoinLinkSheet() {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const link = useQuery({
    queryKey: JOIN_LINK_KEY,
    queryFn: ({ signal }) => fetchJoinLink(signal),
  });
  const copy = useMutation({ mutationFn: (text: string) => navigator.clipboard.writeText(text) });
  const replace = useMutation({
    mutationFn: replaceJoinLink,
    onSuccess: (newLink) => {
      queryClient.setQueryData(JOIN_LINK_KEY, newLink);
      copy.reset();
    },
    onSettled: () => {
      setAsking(false);
    },
  });
  const warning = generalError(replace.error, []);

  return (
    <Sheet title="Join link">
      <Loaded query={link}>
        {(joinLink) => (
          <>
            <p className={styles.code}>{joinLink}</p>
            <p className={styles.helper}>Residents use this link to ask to join.</p>
            {asking ? (
              <AskFirst
                question="Replace the link? The old one stops working at once."
                yes="Replace"
                busy={replace.isPending}
                onYes={() => {
                  replace.mutate();
                }}
                onNo={() => {
                  setAsking(false);
                }}
              />
            ) : (
              <div className={styles.choices}>
                <Button
                  kind="secondary"
                  onPress={() => {
                    replace.reset();
                    copy.mutate(joinLink);
                  }}
                >
                  Copy link
                </Button>
                <Button
                  kind="secondary"
                  onPress={() => {
                    setAsking(true);
                  }}
                >
                  Replace link
                </Button>
              </div>
            )}
            {copy.isSuccess ? <Confirmation>The link is copied.</Confirmation> : null}
            {copy.isError ? (
              <Warning>The link could not be copied. Select it above instead.</Warning>
            ) : null}
            {replace.isSuccess ? (
              <Confirmation>This is the new link. The old one no longer works.</Confirmation>
            ) : null}
            {warning === null ? null : <Warning>{warning}</Warning>}
          </>
        )}
      </Loaded>
    </Sheet>
  );
}
