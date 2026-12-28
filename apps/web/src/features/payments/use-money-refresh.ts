import { useQueryClient } from '@tanstack/react-query';

/** Everything that shows a lot's money, to load again after any of it changed. */
const KEYS = ['payments', 'payment-page', 'refunds', 'bills', 'lot-balances', 'audit-trail'];

export function useMoneyRefresh(): () => Promise<unknown> {
  const queryClient = useQueryClient();
  return () => Promise.all(KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
}
