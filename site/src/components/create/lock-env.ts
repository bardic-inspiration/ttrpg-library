// What the forms' locks share (docs/site/create.md#locks): the create page holds the draft's locks, and each lock toggle and
// repeat item reads and flips them here by path.
import { createContext } from 'preact';

export interface LockEnv {
  has: (path: string) => boolean;
  toggle: (path: string) => void;
}

export const LockContext = createContext<LockEnv | null>(null);
