import { fireEvent, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { wholeDayText } from '../lib/calendar.ts';

/** What a date field sends, such as `2026-12-11T14:00`. */
export function sentDate(name: string): string | undefined {
  return document.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value;
}

/**
 * Picks `2026-12-11`, or `2026-12-11T20:00`, as a person would: opens the field,
 * goes to the month, presses the day and sets the time.
 */
export async function pickDate(user: UserEvent, label: string, moment: string): Promise<void> {
  const [day = '', time] = moment.split('T');
  await user.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
  const dialog = screen.getByRole('dialog');
  const sheet = within(dialog);
  const wanted = new Date(`${day.slice(0, 7)}-01T00:00:00`);
  const shown = () => new Date(`1 ${dialog.querySelector('[aria-live]')?.textContent ?? ''}`);
  while (shown().getTime() !== wanted.getTime()) {
    const turn = shown() < wanted ? 'Month after' : 'Month before';
    await user.click(sheet.getByRole('button', { name: turn }));
  }
  await user.click(sheet.getByRole('button', { name: wholeDayText(day) }));
  if (time !== undefined) {
    fireEvent.change(sheet.getByLabelText('Time'), { target: { value: time } });
    // What a browser does on Escape.
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
  }
}
