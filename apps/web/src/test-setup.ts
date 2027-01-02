import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom draws nothing, so it can't scroll either.
Element.prototype.scrollIntoView = vi.fn<typeof Element.prototype.scrollIntoView>();

// Nothing moves in a test, as for a person who asked their device for less motion.
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), {
    media,
    matches: media === '(prefers-reduced-motion: reduce)',
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });

// Nothing has a size, so nothing changes its size.
window.ResizeObserver = class {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
};

// Nor can it show a file that is only on this device.
URL.createObjectURL = () => 'blob:picture';
URL.revokeObjectURL = () => undefined;

// Remove what each test rendered, so tests never see each other's screens (TEST-9).
afterEach(() => {
  cleanup();
});

// jsdom knows the element, but not how to open it over the page.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};
