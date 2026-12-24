// The toast (docs/site/components.md#component-reference "Toast"): one polite status region per page, which
// `showToast` fills with a short confirmation of what the reader did. A message shows for
// TOAST_MS, and a new one replaces the one showing, restarting the time. A message with an action, such as Undo,
// shows its button and stays TOAST_ACTION_MS; running the action hides the toast.

/** The id of the page's one toast region, which `Toast.astro` renders. */
export const TOAST_ID = 'toast';

/** How long a message shows, in milliseconds. */
export const TOAST_MS = 2600;

/** How long a message with an action shows, in milliseconds. */
export const TOAST_ACTION_MS = 5000;

/** The class that shows the region; without it the region fades out and hides. */
export const TOAST_SHOWN = 'toast--shown';

/** The class of a region showing an action, which takes pointer events while it shows. */
export const TOAST_WITH_ACTION = 'toast--action';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastOptions {
  action?: ToastAction;
  /** A link after the message, to where what it names can be found. */
  link?: { label: string; href: string };
  /** Shows for as long as a message with an action does, for one that takes longer to read. */
  long?: boolean;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shows `message` in the page's toast region, replacing any message showing. Does nothing on a page without one. */
export function showToast(message: string, options: ToastOptions = {}, root: Document = document): void {
  const region = root.getElementById(TOAST_ID);
  if (!region) return;
  clearTimeout(timer);
  const hide = () => region.classList.remove(TOAST_SHOWN, TOAST_WITH_ACTION);
  const { action, link, long } = options;
  if (link) {
    const text = root.createElement('span');
    text.className = 'toast__message';
    text.textContent = message;
    const anchor = root.createElement('a');
    anchor.className = 'toast__action';
    anchor.href = link.href;
    anchor.textContent = link.label;
    region.replaceChildren(text, anchor);
    region.classList.add(TOAST_SHOWN, TOAST_WITH_ACTION);
  } else if (action) {
    const text = root.createElement('span');
    text.className = 'toast__message';
    text.textContent = message;
    const button = root.createElement('button');
    button.type = 'button';
    button.className = 'toast__action';
    button.textContent = action.label;
    let ran = false;
    button.addEventListener('click', () => {
      if (ran) return;
      ran = true;
      clearTimeout(timer);
      hide();
      action.run();
    });
    region.replaceChildren(text, button);
    region.classList.add(TOAST_SHOWN, TOAST_WITH_ACTION);
  } else {
    region.textContent = message;
    region.classList.remove(TOAST_WITH_ACTION);
    region.classList.add(TOAST_SHOWN);
  }
  timer = setTimeout(hide, action || link || long ? TOAST_ACTION_MS : TOAST_MS);
}
