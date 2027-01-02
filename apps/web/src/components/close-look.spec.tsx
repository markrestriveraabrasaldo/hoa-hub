import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CloseLook } from './close-look.tsx';

it('asks for a new link when the photo does not load, and only once', () => {
  const ask = vi.fn<() => void>();
  render(<CloseLook url="/receipt.jpg" alt="Receipt" onExpired={ask} />);
  const photo = screen.getByAltText('Receipt');

  fireEvent.error(photo);
  // The new link does not work either, because the photo is gone.
  fireEvent.error(photo);

  expect(ask).toHaveBeenCalledOnce();
});
