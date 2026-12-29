import type { Lot } from './hoa-api.ts';
import { searchJoinLots } from './member-api.ts';
import { SearchPicker } from '../../components/search-picker.tsx';

interface LotPickerProps {
  readonly joinCode: string;
  readonly picked: Lot | null;
  readonly onPick: (lot: Lot) => void;
  readonly error: string | undefined;
}

/** Picks one lot from an HOA's list. */
export function LotPicker({ joinCode, ...rest }: LotPickerProps) {
  return (
    <SearchPicker
      searchLabel="Find your lot"
      placeholder="Lot number or phase"
      hint="Can’t find it? Ask your HOA Admin."
      legend="Your lot"
      name="lotId"
      nouns={['lot', 'lots']}
      queryKey={['join', joinCode, 'lots']}
      find={(search, signal) => searchJoinLots(joinCode, search, signal)}
      {...rest}
    />
  );
}
