import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FindingMe } from './find-me.ts';
import { FindingNote, MapButtons } from './map-buttons.tsx';

function open(more: Partial<Parameters<typeof MapButtons>[0]> = {}) {
  const press = {
    onBig: vi.fn<() => void>(),
    onZoom: vi.fn<(by: number) => void>(),
    onFindMe: vi.fn<() => void>(),
    onHome: vi.fn<() => void>(),
    onWhole: vi.fn<() => void>(),
  };
  render(<MapButtons isBig={false} finding="off" hasHome hasWay={false} {...press} {...more} />);
  return { press, user: userEvent.setup() };
}
const button = (name: string) => screen.getByRole('button', { name });

describe('the buttons on the map', () => {
  it('leads back home and to the whole village', async () => {
    const { press, user } = open();

    await user.click(button('My home'));
    await user.click(button('Whole village'));
    await user.click(button('Zoom in'));
    await user.click(button('Zoom out'));
    await user.click(button('Full screen'));
    await user.click(button('Where am I'));

    expect(press.onHome).toHaveBeenCalledOnce();
    expect(press.onWhole).toHaveBeenCalledOnce();
    expect(press.onZoom.mock.calls).toEqual([[1], [-1]]);
    expect(press.onBig).toHaveBeenCalledOnce();
    expect(press.onFindMe).toHaveBeenCalledOnce();
  });

  it('has no home for someone without one, and the whole way when there is one', () => {
    open({ hasHome: false, hasWay: true });

    expect(screen.queryByRole('button', { name: 'My home' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Whole village' })).toBeNull();
    expect(button('Whole way')).toBeVisible();
  });

  it('says how to leave full screen, and that the dot is on', () => {
    open({ isBig: true, finding: 'on' });

    expect(button('Leave full screen')).toBeVisible();
    expect(button('Where am I')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('where I am', () => {
  it.each<[FindingMe, RegExp]>([
    ['looking', /Looking for where you are/],
    ['missing', /could not get your location/],
    ['away', /not near the village/],
  ])('says what is going on while it is %s', (finding, words) => {
    render(<FindingNote finding={finding} className="note" />);

    expect(screen.getByRole('status')).toHaveTextContent(words);
  });

  it('says nothing while the dot shows', () => {
    render(<FindingNote finding="on" className="note" />);

    expect(screen.queryByRole('status')).toBeNull();
  });
});
