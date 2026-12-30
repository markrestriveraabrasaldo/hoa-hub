import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { sentDate } from '../test/pick-date.ts';
import { DateField } from './date-field.tsx';
import { DateSpanField } from './date-span-field.tsx';

const button = (name: string | RegExp) => screen.getByRole('button', { name });

function Visit({ end = '' }: { readonly end?: string }) {
  const [value, setValue] = useState({ start: '', end });
  return (
    <DateSpanField
      start={{ label: 'Starts', name: 'startsAt' }}
      end={{ label: 'Ends', name: 'endsAt' }}
      value={value}
      onChange={setValue}
      today="2026-12-30"
      startTime="14:00"
      first="2026-12-30"
      days={1}
    />
  );
}

describe('a start and an end', () => {
  it('are picked one after the other', async () => {
    const user = userEvent.setup();
    render(<Visit />);
    // Without a start, there is nothing that the end could be after.
    await user.click(button('Ends Pick a day and time'));
    expect(button(/^Ends Not set/)).toBeDisabled();
    expect(button('Tuesday, December 29, 2026')).toBeDisabled();
    await user.click(button('Month after'));
    await user.click(button('Saturday, January 2, 2027'));
    await user.click(button('30 minutes later'));
    await user.click(button('Next: ends'));

    expect(button('Friday, January 1, 2027')).toBeDisabled();
    expect(button('Monday, January 4, 2027')).toBeDisabled();
    await user.click(button('Sunday, January 3, 2027'));
    await user.click(button('Done'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button('Ends Sun, Jan 3 4:30 PM')).toHaveFocus();
    expect(sentDate('startsAt')).toBe('2027-01-02T14:30');
    expect(sentDate('endsAt')).toBe('2027-01-03T16:30');
  });

  it('says so when the end is not after the start', async () => {
    const user = userEvent.setup();
    render(<Visit end="2026-12-30T09:00" />);
    await user.click(button('Starts Pick a day and time'));
    await user.click(button('Wednesday, December 30, 2026'));
    await user.click(button('Next: ends'));

    expect(screen.getByRole('alert')).toHaveTextContent('Ends has to be after starts.');
    expect(button('Done')).toHaveAttribute('aria-disabled', 'true');
    await user.click(button('Thursday, December 31, 2026'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('one day', () => {
  it('goes from day to day with the arrow keys, also into the next month', async () => {
    const user = userEvent.setup();
    render(<DateField label="Due date" name="dueOn" defaultValue="2026-12-30" />);
    await user.click(button(/^Due date/));
    button('Wednesday, December 30, 2026').focus();
    await user.keyboard('{ArrowDown}{ArrowLeft}');

    expect(button('Tuesday, January 5, 2027')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sentDate('dueOn')).toBe('2027-01-05');
    expect(button(/^Due date/)).toHaveFocus();
  });

  it('closes without picking when someone presses beside it', async () => {
    const user = userEvent.setup();
    render(<DateField label="Due date" name="dueOn" />);
    await user.click(button('Due date Pick a day'));
    await user.click(screen.getByRole('dialog'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sentDate('dueOn')).toBe('');
  });

  it('is emptied with its form', async () => {
    const user = userEvent.setup();
    render(
      <form>
        <DateField label="Due date" name="dueOn" defaultValue="" />
        <button type="reset">Empty</button>
      </form>,
    );
    await user.click(button(/^Due date/));
    await user.click(screen.getAllByRole('button', { name: /, 20\d\d$/ })[0] ?? document.body);
    expect(sentDate('dueOn')).not.toBe('');
    await user.click(button('Empty'));

    expect(button('Due date Pick a day')).toBeVisible();
  });
});
