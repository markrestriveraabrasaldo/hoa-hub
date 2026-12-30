import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DrawingBar } from './drawing-bar.tsx';

const press = {
  onFinish: vi.fn<() => void>(),
  onUndoPoint: vi.fn<() => void>(),
  onCancel: vi.fn<() => void>(),
};
const names = () => screen.queryAllByRole('button').map(({ textContent }) => textContent);

it('is there only while something is being drawn', () => {
  const { container, rerender } = render(<DrawingBar tool="trace" points={0} {...press} />);
  expect(container).toBeEmptyDOMElement();

  rerender(<DrawingBar tool="pin" points={1} {...press} />);
  expect(container).toBeEmptyDOMElement();
});

it('can finish a lot or a road once it has enough corners', async () => {
  const { rerender } = render(<DrawingBar tool="trace" points={2} {...press} />);
  expect(screen.getByText('2 corners')).toBeVisible();
  expect(names()).toEqual(['Undo corner', 'Cancel']);

  rerender(<DrawingBar tool="trace" points={3} {...press} />);
  expect(names()).toEqual(['Finish lot', 'Undo corner', 'Cancel']);

  rerender(<DrawingBar tool="road" points={1} {...press} />);
  expect(screen.getByText('1 point')).toBeVisible();
  expect(names()).toEqual(['Undo point', 'Cancel']);

  rerender(<DrawingBar tool="road" points={2} {...press} />);
  await userEvent.click(screen.getByRole('button', { name: 'Finish road' }));
  await userEvent.click(screen.getByRole('button', { name: 'Undo point' }));
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(press.onFinish).toHaveBeenCalledOnce();
  expect(press.onUndoPoint).toHaveBeenCalledOnce();
  expect(press.onCancel).toHaveBeenCalledOnce();
});

it('counts the corners of a block, which finishes itself', () => {
  render(<DrawingBar tool="block" points={1} {...press} />);

  expect(screen.getByText('1 of 4 corners')).toBeVisible();
  expect(names()).toEqual(['Undo corner', 'Cancel']);
});
