// The draft's undo history (docs/site/create.md#editing-from-the-preview): the last 50 states, kept apart from the rules-text
// editor's own history, which stays inside its field. Edits that follow one another closely are one step.

export const HISTORY_LIMIT = 50;
/** Edits closer together than this, in milliseconds, share a step. */
export const COALESCE_MS = 600;

export interface History<T> {
  past: T[];
  future: T[];
  /** When the last edit was recorded. */
  at: number;
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], at: 0 });

/** Records an edit that replaces `before`. A redo is no longer possible. */
export function record<T>(history: History<T>, before: T, now: number): History<T> {
  if (history.past.length > 0 && now - history.at < COALESCE_MS) return { ...history, future: [], at: now };
  return { past: [...history.past, before].slice(-HISTORY_LIMIT), future: [], at: now };
}

/** The state before the last step, and the history with `current` set aside for redo. */
export function undo<T>(history: History<T>, current: T): { value: T; history: History<T> } | undefined {
  const value = history.past[history.past.length - 1];
  if (value === undefined) return undefined;
  return { value, history: { past: history.past.slice(0, -1), future: [current, ...history.future], at: 0 } };
}

export function redo<T>(history: History<T>, current: T): { value: T; history: History<T> } | undefined {
  const value = history.future[0];
  if (value === undefined) return undefined;
  return { value, history: { past: [...history.past, current].slice(-HISTORY_LIMIT), future: history.future.slice(1), at: 0 } };
}
