import { ApiError } from '../../lib/api-client.ts';
import { applyChanges, type Change, type Draft } from './draft.ts';
import { keepChanges, type KeptFor } from './kept-changes.ts';
import { addStep, type Step } from './undo.ts';
import { keepEditing, type Save, saveDraft, stopEditing } from './map-editor-api.ts';

/** How long to gather changes before they are saved together. */
const SAVE_AFTER_MS = 2000;
const FIRST_RETRY_MS = 5000;
const LAST_RETRY_MS = 60_000;
const SAY_ACTIVE_EVERY_MS = 60_000;
// The backend takes requests of up to 100 KB. A shape is at most a few.
const MAX_SAVE_CHARACTERS = 60_000;
const MAX_SAVE_CHANGES = 400;
/** The codes for when no answer came from the backend, or it broke. */
const DOWN = ['no_connection', 'no_answer', 'unexpected'];

export type SaveState =
  | { readonly kind: 'saved' | 'saving' | 'not_saved' }
  /** Nothing more is saved until the latest map is loaded. */
  | { readonly kind: 'stopped'; readonly message: string };

export interface SessionView {
  readonly draft: Draft;
  readonly state: SaveState;
  readonly canUndo: boolean;
  /** The last save the backend has. */
  readonly revision: string;
}

/**
 * One person editing one draft: what it looks like now, and getting every
 * change to the backend (add-map, design Decisions 10 and 11). A change shows
 * at once, is kept on the device, and is saved a moment later together with
 * the others.
 */
export class DraftSession {
  private readonly hoaId: number;
  private readonly whose: KeptFor;
  private revision: string;
  private view: SessionView;
  /** What was done since the editor was opened, oldest first. */
  private steps: readonly Step[] = [];
  private readonly listeners = new Set<() => void>();
  /** Changes that are in no save yet, the latest of each shape, oldest first. */
  private readonly waiting = new Map<string, Change>();
  /** The save that got no answer yet, or none that said yes. */
  private sending: Save | undefined;
  private running: Promise<void> | undefined;
  private retryAfter = FIRST_RETRY_MS;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastContact = Date.now();
  private left = false;

  constructor(whose: KeptFor, draft: Draft, revision: string, kept: readonly Change[] = []) {
    this.hoaId = whose.hoaId;
    this.whose = whose;
    this.revision = revision;
    for (const change of kept) {
      this.waiting.set(change.item.key, change);
    }
    this.view = {
      draft: applyChanges(draft, kept),
      state: { kind: kept.length === 0 ? 'saved' : 'saving' },
      canUndo: false,
      revision,
    };
  }

  readonly getView = (): SessionView => this.view;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Starts to save and to say that the editor is at work. Gives back how to leave. */
  readonly start = (): (() => void) => {
    const saveNow = () => {
      if (this.view.state.kind === 'not_saved') {
        void this.save();
      }
    };
    globalThis.addEventListener('pointerdown', this.noteActivity);
    globalThis.addEventListener('keydown', this.noteActivity);
    globalThis.addEventListener('online', saveNow);
    globalThis.addEventListener('pagehide', this.leave);
    globalThis.addEventListener('pageshow', this.comeBack);
    this.comeBack();
    if (this.waiting.size > 0) {
      this.saveIn(SAVE_AFTER_MS);
    }
    return () => {
      globalThis.removeEventListener('pointerdown', this.noteActivity);
      globalThis.removeEventListener('keydown', this.noteActivity);
      globalThis.removeEventListener('online', saveNow);
      globalThis.removeEventListener('pagehide', this.leave);
      globalThis.removeEventListener('pageshow', this.comeBack);
      this.leave();
    };
  };

  /** One step of the editor, of one or more changes. */
  change(...changes: readonly Change[]): void {
    if (this.view.state.kind !== 'stopped') {
      this.steps = addStep(this.steps, changes, this.view.draft);
      this.apply(changes);
    }
  }

  /** Takes back the newest step, as a change like any other. */
  undo(): void {
    const step = this.steps.at(-1);
    if (step !== undefined && this.view.state.kind !== 'stopped') {
      this.steps = this.steps.slice(0, -1);
      this.apply(step.back);
    }
  }

  private apply(changes: readonly Change[]): void {
    for (const change of changes) {
      const { key } = change.item;
      // To the end, so that a lot is let go before another shape takes it.
      this.waiting.delete(key);
      this.waiting.set(key, change);
    }
    this.keep();
    const { state } = this.view;
    this.show({
      draft: applyChanges(this.view.draft, changes),
      state: state.kind === 'not_saved' ? state : { kind: 'saving' },
      canUndo: this.steps.length > 0,
      revision: this.revision,
    });
    if (this.timer === undefined && this.running === undefined) {
      this.saveIn(SAVE_AFTER_MS);
    }
  }

  /** Saves what is left. Gives back the revision that has all of it, or nothing when that did not work. */
  async finishSaving(): Promise<string | undefined> {
    await this.save();
    const { state, revision } = this.view;
    return state.kind === 'saved' ? revision : undefined;
  }

  private readonly leave = (): void => {
    if (this.left) {
      return;
    }
    this.left = true;
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.view.state.kind === 'stopped') {
      return;
    }
    // What does not get through is still on the device, and the lock runs out by itself.
    void this.sayGoodbye();
  };

  private async sayGoodbye(): Promise<void> {
    await this.save();
    // They may have come right back.
    if (this.left) {
      await stopEditing(this.hoaId).catch(() => undefined);
    }
  }

  /** A page can come back as it was, such as with the back button. */
  private readonly comeBack = (): void => {
    if (this.left) {
      this.left = false;
      void this.sayActive();
      if (this.view.state.kind === 'not_saved') {
        void this.save();
      }
    }
  };

  /** The lock stays with someone who is at work. An open tab that nobody uses lets it run out. */
  private readonly noteActivity = (): void => {
    if (Date.now() - this.lastContact > SAY_ACTIVE_EVERY_MS && this.running === undefined) {
      void this.sayActive();
    }
  };

  private async sayActive(): Promise<void> {
    if (this.view.state.kind === 'stopped') {
      return;
    }
    this.lastContact = Date.now();
    const known = this.revision;
    try {
      const { editor, revision } = await keepEditing(this.hoaId);
      if (!editor.isYou) {
        this.stop(`${editor.name} is editing the map now.`);
      } else if (revision !== known && this.revision === known && this.sending === undefined) {
        this.stop('This map was changed somewhere else after you opened it.');
      }
    } catch (error) {
      this.handle(error, () => {
        // No connection. The next save says so if it still matters.
      });
    }
  }

  private saveIn(milliseconds: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.save();
    }, milliseconds);
  }

  /** Saves everything that waits. Done when all of it is saved, or when a save fails. */
  private save(): Promise<void> {
    this.running ??= this.saveAll().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async saveAll(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    while (this.view.state.kind !== 'stopped') {
      // One that got no answer is sent again as it was, because it may have arrived.
      this.sending ??= this.nextSave();
      if (this.sending === undefined) {
        return;
      }
      const { saveId } = this.sending;
      try {
        // One after another, because each save builds on the one before it.
        await saveDraft(this.hoaId, this.sending);
      } catch (error) {
        this.handle(error, () => {
          this.show({ ...this.view, state: { kind: 'not_saved' } });
          if (!this.left) {
            this.saveIn(this.retryAfter);
          }
          this.retryAfter = Math.min(this.retryAfter * 2, LAST_RETRY_MS);
        });
        return;
      }
      this.revision = saveId;
      this.sending = undefined;
      this.lastContact = Date.now();
      this.retryAfter = FIRST_RETRY_MS;
      this.keep();
      this.show({
        ...this.view,
        state: { kind: this.waiting.size === 0 ? 'saved' : 'saving' },
        revision: saveId,
      });
    }
  }

  /** The oldest waiting changes that fit in one request. */
  private nextSave(): Save | undefined {
    const changes: Change[] = [];
    let characters = 0;
    for (const change of this.waiting.values()) {
      characters += JSON.stringify(change).length;
      if (changes.length > 0 && characters > MAX_SAVE_CHARACTERS) {
        break;
      }
      changes.push(change);
      if (changes.length === MAX_SAVE_CHANGES) {
        break;
      }
    }
    for (const { item } of changes) {
      this.waiting.delete(item.key);
    }
    return changes.length === 0
      ? undefined
      : { saveId: crypto.randomUUID(), basedOn: this.revision, changes };
  }

  /** Trying again helps when the connection or the backend is down, not when the backend said no. */
  private handle(error: unknown, whenDown: () => void): void {
    if (error instanceof ApiError && !DOWN.includes(error.code)) {
      this.stop(error.message);
    } else {
      whenDown();
    }
  }

  private stop(message: string): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    // The draft on the screen is not the latest any more, so nothing can go back to it.
    this.steps = [];
    this.show({ ...this.view, state: { kind: 'stopped', message }, canUndo: false });
  }

  private keep(): void {
    const changes = new Map(this.sending?.changes.map((change) => [change.item.key, change]));
    for (const [key, change] of this.waiting) {
      changes.delete(key);
      changes.set(key, change);
    }
    keepChanges(this.whose, [...changes.values()]);
  }

  private show(view: SessionView): void {
    this.view = view;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
