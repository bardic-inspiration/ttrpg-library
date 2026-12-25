// The page form layout (docs/site/create.md#page-forms): the sheet column and the margin.
// Owns focus, the single open editor card, and "go to" navigation from a problem's path.
import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Issue } from '#lib/check/index.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Draft, OwnRecord, PageFormModule, PageProps } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { PageFormContext, type PageFormContextValue } from './context.ts';
import SheetFrame from '#site/components/shared/Sheet.tsx';
import type { AuthorFieldProps } from '../AuthorField.tsx';
import { locate, problemText } from '../problem-text.ts';
import Margin from './Margin.tsx';
import { controlIn, useMarks, type Mark } from './useMarks.ts';
import { isMissing } from './missing.ts';
import './page.css';

export interface PageFormProps {
  form: PageFormModule;
  type: string;
  draft: Draft;
  onChange: (draft: Draft) => void;
  derived?: Record<string, unknown>;
  library?: { type: string; id: string; name: string }[];
  /** The library entries the module's `links` names, with their components, by `<type>/<id>`. */
  linked?: ReadonlyMap<string, Entry>;
  /** The rules data's primitives, from the check bundle. */
  rules?: PageProps['rules'];
  /** Loads more library entries (`<type>/<id>`) into `linked`. */
  load?: (keys: readonly string[]) => void;
  /** The active profile's own records the library has no entry for. */
  mine?: readonly OwnRecord[];
  /** The build outputs the module's `data` names, by file name. */
  data?: Readonly<Record<string, unknown>>;
  /** The id a save writes the draft's entry under. */
  id?: string;
  author: string;
  /** The signed-in profile, whose username is the author. */
  user?: AuthorFieldProps['user'];
  onAuthorChange: (author: string) => void;
  problems: readonly (Issue & { text?: string })[];
  /** Whether controls with a problem are marked, which starts at the author's first edit. */
  marks?: boolean;
  /** Filled with what opens a problem's control, for links to problems outside the form. */
  goToProblem?: { current: ((issue: Issue) => void) | undefined };
  phone: boolean;
  neighbours?: ComponentChildren;
  /** Called whenever the open editor card path changes (e.g. for Copy JSON on a component card). */
  onOpenChange?: (path: string | undefined) => void;
}

/** A path as a CSS attribute value. */
const escapePath = (path: string) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(path) : path.replace(/"/g, '\\"'));

function focusControl(root: HTMLElement | null, path: string): boolean {
  if (!root || !path) return false;
  const escaped = escapePath(path);
  const el = root.querySelector<HTMLElement>(`[data-control-path="${escaped}"]`);
  if (!el) return false;
  const target = controlIn(el);
  target.focus();
  // Clear of the bars that stay at the top, which focusing alone can leave it under.
  target.scrollIntoView?.({ block: 'nearest' });
  return true;
}

/** The printed line's button that opens the card at `path`. */
function lineTrigger(root: HTMLElement | null, path: string): HTMLElement | null {
  return root?.querySelector<HTMLElement>(`[data-card-path="${escapePath(path)}"] > .page-line__trigger`) ?? null;
}

export default function PageForm({
  form,
  type,
  draft,
  onChange,
  derived,
  library,
  linked,
  rules,
  load,
  mine,
  data,
  id,
  author,
  user,
  onAuthorChange,
  problems,
  marks = false,
  goToProblem,
  phone,
  neighbours,
  onOpenChange,
}: PageFormProps) {
  const [open, setOpenState] = useState<string | undefined>(undefined);
  const openRef = useRef<string | undefined>(undefined);
  openRef.current = open;
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const cardsRef = useRef<Map<string, readonly string[] | undefined>>(new Map());
  /** The control to focus once the card holding it is open. */
  const pendingFocusRef = useRef<{ card: string; path: string } | undefined>(undefined);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  const registerCard = useCallback((cardPath: string, controls?: readonly string[]) => {
    cardsRef.current.set(cardPath, controls);
    return () => {
      cardsRef.current.delete(cardPath);
    };
  }, []);

  const setOpen = useCallback((next: string | undefined, opener?: HTMLElement | null) => {
    if (next !== undefined) {
      if (opener) openerRef.current = opener;
      setOpenState(next);
      return;
    }
    // Focus goes back to the line of the card that closes: a card opened by a ghost add, a move, or a problem link has no
    // opener of its own. On a phone too, since the card's bottom Dialog unmounts as it closes and can't give focus back itself.
    const closing = openRef.current;
    setOpenState(undefined);
    const remembered = openerRef.current;
    openerRef.current = null;
    // Closed by a press elsewhere: focus stays where the reader put it.
    if (opener === null) return;
    queueMicrotask(() => {
      const line = closing ? lineTrigger(rootRef.current, closing) : null;
      // A card closed with nothing added has no line left: focus goes to the add that stands where it was.
      const add = closing ? rootRef.current?.querySelector<HTMLElement>(`button[data-control-path="${closing}"]`) : null;
      (line ?? add ?? (remembered?.isConnected ? remembered : null))?.focus();
    });
  }, []);

  const findOwningCard = useCallback((path: string): string | undefined => {
    for (const [cardPath, controls] of cardsRef.current.entries()) {
      if (cardPath === path) return cardPath;
      if (path.startsWith(`${cardPath}.`)) return cardPath;
      if (controls?.includes(path)) return cardPath;
    }
    return undefined;
  }, []);

  const focus = useCallback(
    (path: string) => {
      if (!path) {
        sheetRef.current?.focus();
        return;
      }
      const cardPath = findOwningCard(path);
      if (cardPath && cardPath !== open) {
        pendingFocusRef.current = { card: cardPath, path };
        setOpenState(cardPath);
        return;
      }
      if (!focusControl(rootRef.current, path)) {
        sheetRef.current?.focus();
      }
    },
    [findOwningCard, open],
  );

  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.card !== open) return;
    pendingFocusRef.current = undefined;
    if (!focusControl(rootRef.current, pending.path)) {
      sheetRef.current?.focus();
    }
  }, [open]);

  const marked: Mark[] = marks
    ? problems.flatMap((issue) => {
        if (issue.level !== 'error' || isMissing(issue.message, draft)) return [];
        const path = form.controlOf?.(locate(issue.message));
        return path ? [{ path, text: issue.text ?? problemText(issue.message) }] : [];
      })
    : [];
  const describedBy = useMarks(rootRef, marked, findOwningCard);

  const own = form.own?.(draft);
  const contextValue = useMemo<PageFormContextValue>(
    () => ({ open, setOpen, focus, phone, registerCard, records: library ?? [], ...(own && { own }) }),
    [open, setOpen, focus, phone, registerCard, library, JSON.stringify(own)],
  );

  const pageProps: PageProps = {
    draft,
    onChange,
    ...(derived && { derived }),
    ...(library && { library }),
    ...(linked && { linked }),
    ...(rules && { rules }),
    ...(load && { load }),
    ...(mine && { mine }),
    ...(data && { data }),
    ...(id !== undefined && { id }),
    focus,
    open,
  };

  const handleProblemClick = (issue: Issue) => {
    const path = form.controlOf?.(locate(issue.message));
    focus(path ?? '');
  };
  if (goToProblem) goToProblem.current = handleProblemClick;

  const Sheet = form.Sheet;

  return (
    <PageFormContext.Provider value={contextValue}>
      <div class="page-form" data-type={type} ref={rootRef}>
        <SheetFrame as="div" class="page-form__sheet" ref={sheetRef} tabIndex={-1}>
          <Sheet {...pageProps} />
        </SheetFrame>
        <Margin
          draft={draft}
          onChange={onChange}
          author={author}
          {...(user && { user })}
          onAuthorChange={onAuthorChange}
          problems={problems}
          onProblemClick={handleProblemClick}
          {...(form.marginPanels && {
            panels: form.marginPanels.map((p) => ({ id: p.id, title: p.title, content: <p.Panel {...pageProps} /> })),
          })}
          {...(form.entryFields && { entryFields: <form.entryFields {...pageProps} /> })}
          {...(form.descriptionOnSheet && { descriptionOnSheet: true })}
          {...(neighbours && { neighbours })}
        />
        {/* What describes each marked control. */}
        <div hidden>
          {marked.map((mark, i) => (
            <p key={i} id={describedBy(i)}>{mark.text}</p>
          ))}
        </div>
      </div>
    </PageFormContext.Provider>
  );
}
