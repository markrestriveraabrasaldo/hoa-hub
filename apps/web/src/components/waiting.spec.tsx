import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { type Shape, Waiting } from './waiting.tsx';

it.each<Shape>(['rows', 'stubs', 'statement'])(
  'says in words that it is loading, whatever it looks like: %s',
  (shape) => {
    render(<Waiting shape={shape} />);
    expect(screen.getByRole('status').textContent).toBe('Loading…');
  },
);
