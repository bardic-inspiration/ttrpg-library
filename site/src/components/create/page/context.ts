// Shared context for page forms (docs/site/create.md#page-forms): tracks the one open editor card,
// focus handoff back to its line, phone bottom-sheet mode, and problem-link navigation.
import { createContext } from 'preact';

export interface PageFormContextValue {
  /** Path of the currently open editor card, if any. */
  open: string | undefined;
  /**
   * Opens a card (or closes when `undefined`) and remembers the element to return focus to. A card closed by a press
   * `outside` it returns none: the press has already put focus where it goes.
   */
  setOpen: (path: string | undefined, opener?: HTMLElement | null, reason?: 'outside') => void;
  /** Opens the card holding `path` (if any) and focuses its control; empty path focuses the sheet's top. */
  focus: (path: string) => void;
  /** Whether the viewport is at phone width (<= 820px), where editor cards open as a bottom Dialog. */
  phone: boolean;
  /** Names the draft gives its own parts, by the rules-data field that takes one: a class's option lists (`list`) and table columns (`column`). */
  own?: Readonly<Record<string, readonly string[]>>;
  /** The library's entries, for a field that picks one. */
  records: readonly { type: string; id: string; name: string }[];
  /** Registers a card path and the control paths it holds, so `focus(controlPath)` can open it. */
  registerCard: (cardPath: string, controls?: readonly string[]) => () => void;
}

export const PageFormContext = createContext<PageFormContextValue>({
  open: undefined,
  setOpen: () => {},
  focus: () => {},
  phone: false,
  records: [],
  registerCard: () => () => {},
});
