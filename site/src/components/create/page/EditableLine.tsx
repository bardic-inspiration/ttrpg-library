// Printed line and editor card for page forms (docs/site/create.md#page-forms): clicking or pressing
// Enter on a line opens its EditorCard, a popover over the page (or a bottom Dialog on a phone), so nothing on
// the sheet moves. Only one card is open at a time; Done or Escape closes it and returns focus to the line, and a
// press elsewhere closes it and leaves focus there.
import type { ComponentChildren, RefObject } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import Floating from '#site/components/shared/Floating.tsx';
import { PageFormContext } from './context.ts';

export interface EditorCardProps {
  /** Card path, matching its EditableLine. */
  path: string;
  /** Accessible name for the card region / phone dialog. */
  label: string;
  /** Whether the card is currently open. */
  open: boolean;
  /** Called on Done, Escape, or a press outside; `outside` leaves focus where the press put it. */
  onClose: (reason?: 'outside') => void;
  /** The line the card is placed against. */
  anchor: RefObject<HTMLElement | null>;
  /** Element to return focus to on close (used by the phone bottom Dialog). */
  returnFocus?: () => HTMLElement | null | undefined;
  /** Optional extra actions rendered beside Done in the card footer. */
  actions?: ComponentChildren;
  children: ComponentChildren;
}

export function EditorCard({ path, label, open, onClose, anchor, returnFocus, actions, children }: EditorCardProps) {
  const { phone } = useContext(PageFormContext);

  if (!open) return null;

  if (phone) {
    return (
      <Dialog
        id={`page-card-${path.replace(/[^a-zA-Z0-9_-]/g, '-')}`}
        placement="bottom"
        class="page-card-dialog"
        label={label}
        open={open}
        onClose={() => onClose()}
        {...(returnFocus && { returnFocus })}
        head={<Button onClick={() => onClose()}>Done</Button>}
        {...(actions && { foot: <div class="page-editor-card__actions">{actions}</div> })}
      >
        <div class="page-editor-card__body" data-card-body={path}>
          {children}
        </div>
      </Dialog>
    );
  }

  return (
    <Floating
      class="page-editor-card"
      anchor={anchor}
      open
      trigger="click"
      placement="cover"
      // Focus stays on the line; the card follows it, so Tab goes in.
      focus={false}
      label={label}
      attrs={{ 'data-card-body': path }}
      onClose={(reason) => (reason === 'outside' ? onClose('outside') : onClose())}
    >
      <div class="page-editor-card__body">{children}</div>
      <div class="page-editor-card__foot">
        {actions && <div class="page-editor-card__actions">{actions}</div>}
        <Button onClick={() => onClose()}>Done</Button>
      </div>
    </Floating>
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
  /** A line inside running text, such as the type line: it reads inline. */
  inline?: boolean;
  class?: string;
}

export default function EditableLine({ path, label, controls, children, editor, actions, inline, class: extra }: EditableLineProps) {
  const { open, setOpen, registerCard } = useContext(PageFormContext);
  const triggerRef = useRef<HTMLDivElement>(null);
  /** The line's button, which the card is placed against: an inline line's own box has no size. */
  const anchor = useRef<HTMLElement | null>(null);
  const isOpen = open === path;

  useEffect(() => registerCard(path, controls), [path, registerCard, controls?.join(',')]);

  const getTriggerButton = () => triggerRef.current?.querySelector<HTMLElement>('button') ?? triggerRef.current;

  const toggle = () => {
    if (isOpen) setOpen(undefined);
    else setOpen(path, getTriggerButton());
  };

  return (
    <div class={['page-line', inline && 'page-line--inline', isOpen && 'page-line--open', extra].filter(Boolean).join(' ')} data-card-path={path}
      ref={(el) => {
        triggerRef.current = el;
        anchor.current = el?.querySelector<HTMLElement>(':scope > .page-line__trigger') ?? el;
      }}
    >
      <Button
        variant="ghost"
        class="page-line__trigger"
        data-control-path={path}
        onClick={toggle}
        onKeyDown={(event) => {
          // Focus stays on the line as its card opens, so Escape closes the card from here too.
          if (event.key !== 'Escape' || !isOpen) return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(undefined);
        }}
      >
        <span class="page-line__content">{children}</span>
      </Button>
      <EditorCard
        path={path}
        label={label}
        open={isOpen}
        onClose={(reason) => setOpen(undefined, undefined, reason)}
        anchor={anchor}
        returnFocus={getTriggerButton}
        {...(actions && { actions })}
      >
        {editor}
      </EditorCard>
    </div>
  );
}
