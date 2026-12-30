import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom draws nothing, so it can't scroll either.
Element.prototype.scrollIntoView = vi.fn<typeof Element.prototype.scrollIntoView>();

// Remove what each test rendered, so tests never see each other's screens (TEST-9).
afterEach(() => {
  cleanup();
});
