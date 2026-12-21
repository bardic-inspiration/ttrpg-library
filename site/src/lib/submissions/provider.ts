// Swappable submissions provider contract and active provider registry, as the reviews provider does
// (docs/site/user-library.md#submissions). A hosted adapter replaces the local one without UI changes.
import { createLocalSubmissionsProvider } from './local-provider.ts';
import type { DecideBlock, ReleaseBlock, SubmitBlock, TextProblem, UnpublishBlock } from './rules.ts';
import type { Release, Submission, SubmissionEvent } from './types.ts';

/** Dispatched on `window` whenever this page changes the submissions. */
export const SUBMISSIONS_EVENT = 'ttrpg-library:submissions';

/** Why a mutation was refused. */
export type SubmissionErrorCode = SubmitBlock | UnpublishBlock | DecideBlock | ReleaseBlock | TextProblem | 'not-found' | 'not-author' | 'rename-failed';

export type ReleaseResult = { ok: true; release: Release; submissions: Submission[] } | { ok: false; code: SubmissionErrorCode };

export type SubmissionResult = { ok: true; submission: Submission } | { ok: false; code: SubmissionErrorCode };

/** What the author's side of a submit or resubmit brings: the page's validator count and the policy checkbox. */
export interface SubmitInput {
  /** How many problems the validator finds in the slot being sent. */
  problems: number;
  /** Whether the author ticked "I've read the content policy"; resubmits don't ask again. */
  policyChecked?: boolean;
  /** Ids the library already holds for the entry's type, which a new entry can't take. */
  libraryIds?: readonly string[];
}

export interface SubmissionsProvider {
  /** Every submission in the store; synchronous. A mutation is in the snapshot before its promise resolves. */
  getSnapshot(): Submission[];
  /** Every event in the store, oldest first. */
  getEvents(): SubmissionEvent[];
  /** Calls `listener` on any change, in this page or another tab. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Snapshots the user entry's saved slot as a pending submission: a new entry, or an update to a published one. */
  submit(userEntryKey: string, input: SubmitInput): Promise<SubmissionResult>;
  /**
   * Sends the working slot, else the saved one, as the next version: over a pending or changes-requested one, or after a
   * rejection, when a new entry's id is checked again as at submit.
   */
  resubmit(id: string, input: SubmitInput): Promise<SubmissionResult>;
  /** Takes a pending submission back; the entry reads Saved again. */
  withdraw(id: string): Promise<SubmissionResult>;
  /** Asks for a published entry to leave the Library in the next release; approved with no moderator. */
  unpublish(userEntryKey: string): Promise<SubmissionResult>;
  /** The owner answers in the thread. */
  reply(id: string, body: string): Promise<SubmissionResult>;
  /** A moderator approves a pending submission: it joins the next release. */
  approve(id: string): Promise<SubmissionResult>;
  /** A moderator comments; with `needsChanges`, the submission goes back to its author as changes requested. */
  comment(id: string, body: string, needsChanges: boolean): Promise<SubmissionResult>;
  /** A moderator rejects a pending or changes-requested submission, with the reason the author sees. */
  reject(id: string, reason: string): Promise<SubmissionResult>;
  /**
   * An admin starts a release of every approved submission. The local adapter publishes the batch at once: new entries and
   * updates read published and their user entries take a `publishedKey`; unpublishes read unpublished and lose it.
   */
  startRelease(): Promise<ReleaseResult>;
  /** Every release, oldest first. */
  releases(): Release[];
}

let activeProvider: SubmissionsProvider | null = null;

/** The active provider, creating the local adapter on first access. */
export function getSubmissionsProvider(): SubmissionsProvider {
  if (!activeProvider) activeProvider = createLocalSubmissionsProvider();
  return activeProvider;
}

/** Replaces the active provider (for tests or a future hosted adapter). */
export function setSubmissionsProvider(provider: SubmissionsProvider): void {
  activeProvider = provider;
}

/** Resets the active provider so the next call creates a fresh local adapter; for tests. */
export function resetSubmissionsProvider(): void {
  activeProvider = null;
}
