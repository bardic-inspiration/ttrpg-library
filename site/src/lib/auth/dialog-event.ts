// Window event that opens the shared Sign In / Create Account dialog from any island
// (desktop top bar, mobile contents drawer, or the profile page).

/** Window event name for opening the authentication dialog. */
export const OPEN_AUTH_DIALOG_EVENT = 'ttrpg-library:auth-dialog';

/** Initial tab shown when the authentication dialog opens. */
export type AuthDialogMode = 'signin' | 'signup';

export interface OpenAuthDialogDetail {
  mode?: AuthDialogMode;
  trigger?: HTMLElement | null;
}

/** Requests that the header's authentication dialog open in the given mode. */
export function openAuthDialog(detail: OpenAuthDialogDetail = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenAuthDialogDetail>(OPEN_AUTH_DIALOG_EVENT, { detail }));
}

/** A sign-in can replace its opener, and a resize can move Account into Contents. */
export function authFocusTarget(opener?: HTMLElement | null): HTMLElement | null {
  const account = document.querySelector<HTMLElement>('.header-actions__account button');
  const menu = document.querySelector<HTMLElement>('.site-header__menu');
  for (const target of [opener, account, menu]) {
    if (!target?.isConnected || target === document.body || target.closest('[hidden], [inert], :disabled')) continue;
    if (target.checkVisibility?.() !== false) return target;
  }
  return null;
}
