// The menu (docs/site/components.md#component-reference "Menu"): a Popover whose panel is a list of actions, one
// button per item. Arrow keys, Home, and End move between items; choosing one closes the menu, returns focus to
// its button, and runs the action, so an action that opens a dialog hands focus on from there.
import { useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Popover from './Popover.tsx';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  /** Shown in place of the label, which stays the accessible name, such as a die's drawing. */
  content?: ComponentChildren;
  /** Marks the choice in force, in a menu that sets one value. */
  current?: boolean;
}

export interface MenuProps {
  id: string;
  /** The menu's name, shown at its top and read as its accessible name. */
  label: string;
  class?: string;
  /** The trigger button's content; defaults to the label. */
  trigger?: ComponentChildren;
  /** The trigger button's class, for a menu printed in text rather than set as a button. */
  buttonClass?: string;
  /** A class for the panel, such as a named layout. */
  panelClass?: string;
  items: MenuItem[];
}

export default function Menu({ id, label, class: wrapper = 'menu', trigger, buttonClass = 'button button--secondary', panelClass, items }: MenuProps) {
  const list = useRef<HTMLUListElement>(null);
  const move = (event: KeyboardEvent) => {
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    if (buttons.length === 0) return;
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    buttons[(to + buttons.length) % buttons.length]!.focus();
  };
  return (
    <Popover id={id} label={label} class={wrapper} buttonClass={buttonClass} panelClass={['floating--menu', panelClass].filter(Boolean).join(' ')} trigger={trigger ?? label}>
      {(close) => (
        <ul class="menu__list" ref={list} onKeyDown={move}>
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                class="menu__item"
                aria-label={item.content !== undefined ? item.label : undefined}
                aria-current={item.current || undefined}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.content ?? item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}
