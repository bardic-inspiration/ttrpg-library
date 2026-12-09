// The shared preview shell (docs/site.md#gallery "The preview pane", docs/site.md#rules-pages):
// from 69rem (`PANE_QUERY`), a sticky pane beside the list with a sticky head, scrolling body, and
// optional foot; below it, the shared Drawer risen from the bottom as a modal sheet. Escape and
// closing restore focus via `returnFocus`.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import Drawer from './Drawer.tsx';
import './shared.css';

/** From this width up the preview is a pane beside the list; below it, a bottom modal drawer. */
export const PANE_QUERY = '(width >= 69rem)';

/** Whether `PANE_QUERY` matches (or the explicit test override when provided). */
export function usePaneQuery(override?: boolean, query: string = PANE_QUERY): boolean {
  const list = () => (typeof window === 'undefined' || typeof window.matchMedia !== 'function' ? undefined : window.matchMedia(query));
  const [matches, setMatches] = useState(() => override ?? list()?.matches ?? false);

  useEffect(() => {
    if (override !== undefined) return;
    const media = list();
    if (!media) return;
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [override, query]);

  return override ?? matches;
}

export interface PreviewShellProps {
  id: string;
  /** The id of the heading that names the preview. */
  labelledBy: string;
  open: boolean;
  /** Render as a bottom modal drawer rather than a sticky pane; defaults to `!usePaneQuery()`. */
  modal?: boolean;
  /** The media query for the pane, when the list sits in a narrower column than the page; defaults to `PANE_QUERY`. */
  paneQuery?: string;
  onClose: () => void;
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
  paneQuery,
  onClose,
  returnFocus,
  type,
  scrollKey,
  class: extra,
  head,
  children,
  foot,
}: PreviewShellProps) {
  const wide = usePaneQuery(modalOverride === undefined ? undefined : !modalOverride, paneQuery);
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
      <Drawer
        id={id}
        labelledBy={labelledBy}
        open
        onClose={onClose}
        placement="bottom"
        class={['preview-pane preview-pane--sheet', extra].filter(Boolean).join(' ')}
        head={head}
        foot={foot}
      >
        <div ref={scroller} data-type={type}>
          {children}
        </div>
      </Drawer>
    );
  }

  return (
    <section
      id={id}
      class={['preview-pane preview-pane--pane', extra].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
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
