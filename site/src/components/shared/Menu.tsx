// The menu (docs/site/components.md#component-reference "Menu"): a Popover whose panel is a list of actions, one
// button per item. Arrow keys, Home, and End move between items; choosing one closes the menu, returns focus to
// its button, and runs the action, so an action that opens a dialog hands focus on from there.
import { useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Popover from './Popover.tsx';

export interface MenuItem {
  label: string;
  onSelect: () => void;
}

export interface MenuProps {
  id: string;
  /** The menu's name, shown at its top and read as its accessible name. */
  label: string;
  class?: string;
  /** The trigger button's content; defaults to the label. */
  trigger?: ComponentChildren;
  items: MenuItem[];
}

export default function Menu({ id, label, class: wrapper = 'menu', trigger, items }: MenuProps) {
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
    <Popover id={id} label={label} class={wrapper} buttonClass="button button--secondary" panelClass="floating--menu" trigger={trigger ?? label}>
      {(close) => (
        <ul class="menu__list" ref={list} onKeyDown={move}>
          {items.map((item) => (
            <li key={item.label}>
              <button
                type="button"
                class="menu__item"
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}
