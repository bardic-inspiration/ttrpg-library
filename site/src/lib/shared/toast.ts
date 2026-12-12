// The toast (docs/site/components.md#component-reference "Toast"): one polite status region per page, which
// `showToast` fills with a short confirmation of what the reader did. A message shows for
// TOAST_MS, and a new one replaces the one showing, restarting the time.

/** The id of the page's one toast region, which `Toast.astro` renders. */
export const TOAST_ID = 'toast';

/** How long a message shows, in milliseconds. */
export const TOAST_MS = 2600;

/** The class that shows the region; without it the region fades out and hides. */
export const TOAST_SHOWN = 'toast--shown';

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shows `message` in the page's toast region, replacing any message showing. Does nothing on a page without one. */
export function showToast(message: string, root: Document = document): void {
  const region = root.getElementById(TOAST_ID);
  if (!region) return;
  clearTimeout(timer);
  region.textContent = message;
  region.classList.add(TOAST_SHOWN);
  timer = setTimeout(() => region.classList.remove(TOAST_SHOWN), TOAST_MS);
}
