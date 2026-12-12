// Tablist keyboard navigation and progressive enhancement (docs/site/components.md#component-reference).
// Pure navigation math is used by the Astro progressive enhancer initTabs().

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  sublabel?: string;
  /** Dots under a chip's count (a spell level's slots), with what they count for assistive technology ("4 slots"). */
  dots?: { count: number; label: string };
}

/** DOM id for a tab button. */
export const tabDomId = (prefix: string, id: string): string => `${prefix}-tab-${id}`;

/** DOM id for a tab panel. */
export const tabPanelDomId = (prefix: string, id: string): string => `${prefix}-panel-${id}`;

/**
 * Next tab index for horizontal WAI-ARIA tablist keys (`ArrowLeft`, `ArrowRight`, `Home`, `End`).
 * Returns `undefined` when the key does not navigate tabs or `count <= 0`.
 */
export function nextTabIndex(current: number, count: number, key: string): number | undefined {
  if (count <= 0) return undefined;
  const idx = current >= 0 && current < count ? current : 0;
  if (key === 'ArrowRight') return (idx + 1) % count;
  if (key === 'ArrowLeft') return (idx - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
}

/**
 * Progressively enhances static `[data-tabs]` containers rendered by `Tabs.astro`:
 * reveals the tablist, hides fallback print/no-JS labels and inactive panels, and wires
 * click and keyboard (`ArrowLeft`/`ArrowRight`/`Home`/`End`) switching.
 */
export function initTabs(root: ParentNode = document): void {
  const containers: HTMLElement[] = [];
  if (root instanceof HTMLElement && root.matches('[data-tabs]')) containers.push(root);
  for (const el of root.querySelectorAll<HTMLElement>('[data-tabs]')) containers.push(el);

  for (const container of containers) {
    if (container.hasAttribute('data-tabs-ready')) continue;
    const tablist = container.querySelector<HTMLElement>('[role="tablist"]');
    const tabs = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].filter(
      (tab) => tab.closest('[data-tabs]') === container,
    );
    const panels = [...container.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter(
      (panel) => panel.closest('[data-tabs]') === container,
    );
    if (!tablist || tabs.length === 0) continue;

    container.setAttribute('data-tabs-ready', '');
    tablist.hidden = false;

    for (const label of container.querySelectorAll<HTMLElement>('.tabs__fallback-label')) {
      if (label.closest('[data-tabs]') === container) label.hidden = true;
    }

    const activate = (index: number, focus = false) => {
      if (index < 0 || index >= tabs.length) return;
      const activeControls = tabs[index]!.getAttribute('aria-controls');
      for (let i = 0; i < tabs.length; i++) {
        const selected = i === index;
        tabs[i]!.setAttribute('aria-selected', String(selected));
        tabs[i]!.tabIndex = selected ? 0 : -1;
      }
      for (const panel of panels) {
        panel.hidden = panel.id !== activeControls;
      }
      if (focus) tabs[index]!.focus();
    };

    const initial = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    activate(initial >= 0 ? initial : 0, false);

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activate(index, false));
    });

    tablist.addEventListener('keydown', (event) => {
      const targetTab = (event.target as Element | null)?.closest<HTMLButtonElement>('[role="tab"]');
      const current = targetTab ? tabs.indexOf(targetTab) : tabs.indexOf(document.activeElement as HTMLButtonElement);
      const fallback = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
      const next = nextTabIndex(current >= 0 ? current : Math.max(0, fallback), tabs.length, event.key);
      if (next === undefined) return;
      event.preventDefault();
      activate(next, true);
    });
  }
}
