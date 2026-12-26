// Printed line and editor card for page forms (docs/site/create.md#page-forms): clicking or pressing
// Enter on a line opens its EditorCard as a popover beside it, so the sheet never moves (or in a bottom Dialog
// on a phone). Only one card is open at a time; Done or Escape closes it and returns focus to the line, and a press
// outside it closes it where the reader pressed. Every edit is already in the draft, so closing loses nothing.
import type { ComponentChildren, RefObject } from 'preact';
import { useContext, useId, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import Floating, { type FloatingClose } from '#site/components/shared/Floating.tsx';
import { focusAdded, keepFocus } from '#site/components/shared/focus.ts';
import { PageFormContext } from './context.ts';
import { openBeside } from './link.ts';

export interface EditorCardProps {
  /** Card path, matching its EditableLine. */
  path: string;
  /** Accessible name for the card region / phone dialog. */
  label: string;
  /** Whether the card is currently open. */
  open: boolean;
  /** Called on Done, Escape, or a press outside the card. */
  onClose: (reason: 'done' | FloatingClose) => void;
  /** The printed line the card opens beside. */
  anchor: RefObject<HTMLElement | null>;
  /** Element to return focus to on close (used by the phone bottom Dialog). */
  returnFocus?: () => HTMLElement | null | undefined;
  /** Optional extra actions rendered beside Done in the card footer. */
  actions?: ComponentChildren;
  children: ComponentChildren;
}

export function EditorCard({ path, label, open, onClose, anchor, returnFocus, actions, children }: EditorCardProps) {
  const { phone } = useContext(PageFormContext);

  // A problem link or a level cell can open the card of a line that is off the screen: the page goes to the line, and the card with it.
  useLayoutEffect(() => {
    const line = open && !phone ? anchor.current : null;
    if (!line) return;
    const { top, bottom } = line.getBoundingClientRect();
    if (bottom < 0 || top > window.innerHeight) line.scrollIntoView?.({ block: 'nearest' });
  }, [open, phone]);

  if (!open) return null;

  if (phone) {
    return (
      <Dialog
        id={`page-card-${path.replace(/[^a-zA-Z0-9_-]/g, '-')}`}
        placement="bottom"
        class="page-card-dialog"
        label={label}
        open={open}
        onClose={() => onClose('escape')}
        {...(returnFocus && { returnFocus })}
        head={<Button onClick={() => onClose('done')}>Done</Button>}
        {...(actions && { foot: <div class="page-editor-card__actions">{actions}</div> })}
      >
        <div class="page-editor-card__body" data-card-body={path}>
          {children}
        </div>
      </Dialog>
    );
  }

  return (
    <Floating anchor={anchor} open trigger="click" placement="cover" topLayer label={label} class="page-editor-card" attrs={{ 'data-card-body': path }} onClose={onClose}>
      <div class="page-editor-card__body">{children}</div>
      <div class="page-editor-card__foot">
        {actions && <div class="page-editor-card__actions">{actions}</div>}
        <Button onClick={() => onClose('done')}>Done</Button>
      </div>
    </Floating>
  );
}

export interface RemoveFromCardProps {
  /** The line's path, as its EditableLine has it. */
  path: string;
  onRemove: () => void;
  /** What goes, where that's more than the line. */
  item?: () => Element | null | undefined;
  children?: ComponentChildren;
}

/** A card's Remove: the card closes, and focus stays near where its line was. */
export function RemoveFromCard({ path, onRemove, item, children = 'Remove' }: RemoveFromCardProps) {
  const { setOpen } = useContext(PageFormContext);
  return (
    <Button
      variant="ghost"
      onClick={() => {
        keepFocus(item ? item() : document.querySelector(`[data-card-path="${path}"]`));
        setOpen(undefined, null);
        onRemove();
      }}
    >
      {children}
    </Button>
  );
}

export interface EditableLineProps {
  /** Unique path for this line's editor card (e.g. `casting`, `effects.0`). */
  path: string;
  /** Accessible name for the line's editor card; the line's own name is what it prints. */
  label: string;
  /** Control paths inside this card, so problem links can open it. */
  controls?: readonly string[];
  /** The printed line shown on the sheet. */
  children?: ComponentChildren;
  /** The fields shown inside the card when open. */
  editor: ComponentChildren;
  /** Optional extra actions rendered in the card footer beside Done. */
  actions?: ComponentChildren;
  /** A line inside running text, such as the type line: it reads inline, as its own button, so it prints no links. */
  inline?: boolean;
  /** A faint note beside the line, not part of what it prints, such as what a package is worth. */
  aside?: ComponentChildren;
  /** It prints only what's missing, so opening it adds, and its first box takes the cursor. */
  empty?: boolean;
}

export default function EditableLine({ path, label, controls, children, editor, actions, inline, empty, aside }: EditableLineProps) {
  const { open, setOpen, registerCard } = useContext(PageFormContext);
  const contentId = useId();
  const triggerRef = useRef<HTMLDivElement>(null);
  const isOpen = open === path;

  // As the line is drawn, so a problem link always finds its card.
  useLayoutEffect(() => registerCard(path, controls), [path, registerCard, controls?.join(',')]);

  const getTriggerButton = () => triggerRef.current?.querySelector<HTMLElement>(':scope > .page-line__trigger') ?? triggerRef.current;
  const anchor = useMemo<RefObject<HTMLElement | null>>(() => ({ get current() { return getTriggerButton(); } }), []);

  const toggle = () => {
    if (isOpen) setOpen(undefined);
    else {
      if (empty) focusAdded(getTriggerButton());
      setOpen(path, getTriggerButton());
    }
  };
  const trigger = {
    variant: 'ghost',
    class: 'page-line__trigger',
    'data-control-path': path,
    onClick: toggle,
    onKeyDown: (event: KeyboardEvent) => {
      // A problem link or a second press can leave focus on the line while its card is open, so Escape closes it from here too.
      if (event.key !== 'Escape' || !isOpen) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(undefined);
    },
  } as const;

  return (
    <div class={['page-line', inline && 'page-line--inline', isOpen && 'page-line--open'].filter(Boolean).join(' ')} data-card-path={path} ref={triggerRef}>
      {inline ? (
        <Button {...trigger}>
          <span class="page-line__content">{children}</span>
        </Button>
      ) : (
        <>
          {/* The button lies under the text rather than around it, so the line's links are links and not a button's content. */}
          <Button {...trigger} aria-labelledby={contentId}>
            {null}
          </Button>
          <div class="page-line__content" id={contentId} onClick={(event) => !openBeside(event) && toggle()}>
            {children}
          </div>
          {aside && <span class="page-line__aside page-inline-note">{aside}</span>}
        </>
      )}
      <EditorCard
        path={path}
        label={label}
        open={isOpen}
        anchor={anchor}
        onClose={(reason) => setOpen(undefined, reason === 'outside' ? null : undefined)}
        returnFocus={getTriggerButton}
        {...(actions && { actions })}
      >
        {editor}
      </EditorCard>
    </div>
  );
}
