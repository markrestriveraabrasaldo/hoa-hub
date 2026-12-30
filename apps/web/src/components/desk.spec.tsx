import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Desk, type MenuItem } from './desk.tsx';

const MENU: readonly MenuItem[] = [
  { to: '/payments', label: 'Payments', tab: { label: 'Payments', icon: 'bill' } },
  { to: '/lots', label: 'Lots' },
  { to: '/dues', label: 'Dues' },
];

const withCount = (count: number): MenuItem[] => [
  { to: '/payments', label: 'Payments', tab: { label: 'Payments', icon: 'bill' }, count },
];

function openAt(path: string, menu = MENU) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <Desk
            kicker="HOA Admin"
            organisation="WC-3A"
            menu={menu}
            person={{ to: '/account', name: 'Maria Lim', email: 'maria.lim@hoa-hub.test' }}
            foot={<button>Sign out</button>}
          >
            <p>The page</p>
          </Desk>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return { user: userEvent.setup(), path: () => router.state.location.pathname };
}

const more = () => screen.getByRole('button', { name: 'More' });

describe('More, on the bottom tabs of an admin', () => {
  it('opens the pages without a tab, and closes when one of them is opened', async () => {
    const { user, path } = openAt('/payments');
    expect(more()).toHaveAttribute('aria-expanded', 'false');

    await user.click(more());
    expect(more()).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('link', { name: 'Dues' }));
    expect(path()).toBe('/dues');
    expect(more()).toHaveAttribute('aria-expanded', 'false');
  });

  it('is marked at a page without a tab, and so is that page', () => {
    openAt('/lots');

    expect(more()).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('link', { name: 'Lots' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Payments' })).not.toHaveAttribute('aria-current');
  });

  it('is not marked at a page that has a tab', () => {
    openAt('/payments');

    expect(more()).toHaveAttribute('aria-current', 'false');
    expect(screen.getByRole('link', { name: 'Payments' })).toHaveAttribute('aria-current', 'page');
  });

  it('closes when the page it is already at is pressed', async () => {
    const { user } = openAt('/lots');

    await user.click(more());
    await user.click(screen.getByRole('link', { name: 'Lots' }));

    expect(more()).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes with Escape, and gives the keyboard back to More', async () => {
    const { user } = openAt('/payments');

    await user.click(more());
    await user.tab();
    await user.keyboard('{Escape}');

    expect(more()).toHaveAttribute('aria-expanded', 'false');
    expect(more()).toHaveFocus();
  });

  it('closes when the page beside it is pressed', async () => {
    const { user } = openAt('/payments');

    await user.click(more());
    await user.click(screen.getByRole('button', { name: 'Close the menu' }));

    expect(more()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('the numbers of what waits', () => {
  it('are on the page they are about, also for a screen reader', () => {
    openAt('/payments', withCount(3));

    expect(screen.getByRole('link', { name: 'Payments, 3 waiting' })).toHaveTextContent('3');
  });

  it('are not there when nothing waits', () => {
    openAt('/payments', withCount(0));

    expect(screen.getByRole('link', { name: 'Payments' })).not.toHaveTextContent('0');
  });

  it('stay short', () => {
    openAt('/payments', withCount(140));

    expect(screen.getByRole('link', { name: 'Payments, 140 waiting' })).toHaveTextContent('99+');
  });
});
