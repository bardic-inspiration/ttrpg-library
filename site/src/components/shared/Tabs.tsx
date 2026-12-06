// Tabs (docs/styling.md#shared-components): WAI-ARIA tablist with roving tabindex,
// ArrowLeft/ArrowRight/Home/End navigation (calling preventDefault so EntrySetNav does not page),
// optional count badge, and optional sublabel.
import type { ComponentChildren } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import { nextTabIndex, tabDomId, tabPanelDomId, type TabItem } from '../../lib/tabs.ts';
import './shared.css';

export type { TabItem };

export interface TabsProps {
  /** Accessible name for the tablist. */
  label: string;
  /** Optional base id prefix for tab and panel ids. */
  id?: string;
  items: TabItem[];
  /** Controlled active tab id. */
  activeId?: string;
  /** Initial active tab id when uncontrolled. */
  defaultActiveId?: string;
  onChange?: (id: string) => void;
  /** Pre-built panels keyed by item id. */
  panels?: Record<string, ComponentChildren>;
  /** Render callback for each tab's panel content. */
  renderPanel?: (item: TabItem) => ComponentChildren;
  class?: string;
}

export default function Tabs({
  label,
  id,
  items,
  activeId,
  defaultActiveId,
  onChange,
  panels,
  renderPanel,
  class: extra,
}: TabsProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const [internalId, setInternalId] = useState(defaultActiveId ?? items[0]?.id ?? '');
  const isControlled = activeId !== undefined;
  const currentRaw = isControlled ? activeId : internalId;
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === currentRaw));
  const currentId = items[activeIndex]?.id ?? '';
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const selectIndex = (index: number) => {
    const item = items[index];
    if (!item) return;
    if (!isControlled) setInternalId(item.id);
    onChange?.(item.id);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const targetTab = (event.target as Element | null)?.closest<HTMLButtonElement>('[role="tab"]');
    const current = targetTab ? tabRefs.current.indexOf(targetTab) : activeIndex;
    const next = nextTabIndex(current >= 0 ? current : activeIndex, items.length, event.key);
    if (next === undefined) return;
    event.preventDefault();
    selectIndex(next);
    tabRefs.current[next]?.focus();
  };

  const hasPanels = panels !== undefined || renderPanel !== undefined;

  return (
    <div id={id} class={['tabs', extra].filter(Boolean).join(' ')}>
      <div class="tabs__list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {items.map((item, index) => {
          const selected = item.id === currentId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              class={['tabs__tab', item.sublabel !== undefined && 'tabs__tab--stacked'].filter(Boolean).join(' ')}
              id={tabDomId(baseId, item.id)}
              aria-selected={selected}
              aria-controls={tabPanelDomId(baseId, item.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectIndex(index)}
            >
              {item.sublabel !== undefined && <span class="tabs__sublabel">{item.sublabel}</span>}
              <span class="tabs__label">{item.label}</span>
              {item.count !== undefined && <span class="tabs__count">{item.count}</span>}
            </button>
          );
        })}
      </div>
      {hasPanels &&
        items.map((item) => {
          const selected = item.id === currentId;
          return (
            <div
              key={item.id}
              role="tabpanel"
              class="tabs__panel"
              id={tabPanelDomId(baseId, item.id)}
              aria-labelledby={tabDomId(baseId, item.id)}
              hidden={!selected}
            >
              {panels ? panels[item.id] : renderPanel?.(item)}
            </div>
          );
        })}
    </div>
  );
}
