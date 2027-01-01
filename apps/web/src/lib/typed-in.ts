/** The fields someone typed in or changed since the page was opened. A search box keeps nothing that could be lost. */
const typedIn = new Set<Element>();

function note({ target }: Event): void {
  if (
    (target instanceof HTMLInputElement && target.type !== 'search') ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    typedIn.add(target);
  }
}

/** Listens until the function it gives back is called. */
export function watchTyping(): () => void {
  document.addEventListener('input', note, true);
  return () => {
    document.removeEventListener('input', note, true);
    typedIn.clear();
  };
}

/** Whether a form on the page holds something that would be lost by leaving. */
export function hasTyped(): boolean {
  for (const field of typedIn) {
    if (!field.isConnected) {
      // Its form was sent or closed.
      typedIn.delete(field);
    } else if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
      return true;
    } else if (field.value !== '') {
      return true;
    }
  }
  return false;
}
