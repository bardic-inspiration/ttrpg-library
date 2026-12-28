// The shared preview shell (docs/site/gallery.md#gallery "The preview pane", docs/site/rules.md#rules-pages):
// from 69rem (`PANE_QUERY`), a sticky pane beside the list with a sticky head, scrolling body, and
// optional foot; below it, the shared Dialog as a modal sheet, risen from the bottom unless
// `placement` says otherwise. Escape and closing restore focus via `returnFocus`. A pane given no
// `onClose` stays open.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import Dialog from './Dialog.tsx';
import './shared.css';

/** From this width up the preview is a pane beside the list; below it, a bottom modal dialog. */
export const PANE_QUERY = '(width >= 69rem)';

/** Whether `PANE_QUERY` matches (or the explicit test override when provided). */
export function usePaneQuery(override?: boolean): boolean {
  const list = () => (typeof window === 'undefined' || typeof window.matchMedia !== 'function' ? undefined : window.matchMedia(PANE_QUERY));
  const [matches, setMatches] = useState(() => override ?? list()?.matches ?? false);

  useEffect(() => {
    if (override !== undefined) return;
    const media = list();
    if (!media) return;
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [override]);

  return override ?? matches;
}

export interface PreviewShellProps {
  id: string;
  /** The id of the heading that names the preview. */
  labelledBy: string;
  open: boolean;
  /** Render as a bottom modal dialog rather than a sticky pane; defaults to `!usePaneQuery()`. */
  modal?: boolean;
  /** Where the modal dialog sits; from the bottom by default. */
  placement?: 'bottom' | 'right';
  /** Closes the preview. A pane with none stays open; a modal dialog needs one. */
  onClose?: () => void;
  /** Control to focus when the preview closes. */
  returnFocus?: () => HTMLElement | null | undefined;
  /** Accent type (`data-type`) applied to the preview sheet. */
  type?: string;
  /** Changing value that resets the preview body scroll position to the top. */
  scrollKey?: string;
  class?: string;
  head: ComponentChildren;
  children: ComponentChildren;
  foot?: ComponentChildren;
}

export default function PreviewShell({
  id,
  labelledBy,
  open,
  modal: modalOverride,
  placement = 'bottom',
  onClose,
  returnFocus,
  type,
  scrollKey,
  class: extra,
  head,
  children,
  foot,
}: PreviewShellProps) {
  const wide = usePaneQuery(modalOverride === undefined ? undefined : !modalOverride);
  const modal = modalOverride ?? !wide;
  const scroller = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open && wasOpen.current) returnFocus?.()?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (open) scroller.current?.scrollTo?.({ top: 0 });
  }, [open, scrollKey]);

  if (!open) return null;

  if (modal) {
    return (
      <Dialog
        id={id}
        labelledBy={labelledBy}
        open
        onClose={() => onClose?.()}
        placement={placement}
        class={['preview-pane preview-pane--sheet', extra].filter(Boolean).join(' ')}
        head={head}
        foot={foot}
      >
        <div ref={scroller} data-type={type}>
          {children}
        </div>
      </Dialog>
    );
  }

  return (
    <section
      id={id}
      class={['preview-pane preview-pane--pane', extra].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !onClose) return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div ref={scroller} class="preview-pane__sheet" data-type={type}>
        <header class="preview-pane__head">{head}</header>
        <div class="preview-pane__body">{children}</div>
        {foot !== undefined && <footer class="preview-pane__foot">{foot}</footer>}
      </div>
    </section>
  );
}
