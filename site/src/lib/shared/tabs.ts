// Tablist keyboard navigation and progressive enhancement (docs/site/components.md#component-reference).
// Pure navigation math is used by the Astro progressive enhancer initTabs().

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  sublabel?: string;
  /** Dots under a chip's count (a spell level's slots), with what they count for assistive technology ("4 slots"). */
  dots?: { count: number; label: string };
  /** A tab kept out of the bar: its panel shows until a tab in the bar is chosen (Chapters before a chapter is picked). */
  hidden?: boolean;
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

/** A ready container's tabs and how to select one; set by initTabs, read when a hash opens a tab. */
const controllers = new WeakMap<HTMLElement, { tabs: HTMLButtonElement[]; activate: (index: number) => void }>();
let listening = false;

const hashContainers = (doc: ParentNode): HTMLElement[] => [...doc.querySelectorAll<HTMLElement>('[data-tabs][data-tabs-hash][data-tabs-ready]')];
const depth = (el: Element): number => {
  let n = 0;
  for (let node = el.parentElement?.closest('[data-tabs]'); node; node = node.parentElement?.closest('[data-tabs]')) n++;
  return n;
};

/**
 * Opens the tab a hash names (`#chapter-2`), after the tabs it sits in. A hash-enabled `Tabs` resolves an
 * old hash through its aliases; a hash naming no tab but starting with a tab's id and a hyphen (`#lore-…`,
 * an anchor inside that tab's panel) opens that tab. Where two tabs share the id, the innermost opens.
 * Returns whether a tab opened.
 */
export function openTabFromHash(hash: string, doc: ParentNode = document): boolean {
  const containers = hashContainers(doc);
  if (containers.length === 0) return false;
  let id = decodeURIComponent(hash.replace(/^#/, ''));
  if (!id) return false;
  for (const container of containers) {
    const aliases = JSON.parse(container.dataset.tabsAliases ?? '{}') as Record<string, string>;
    id = aliases[id] ?? id;
  }
  const tabs = containers.flatMap((container) => controllers.get(container)?.tabs ?? []);
  let matches = tabs.filter((tab) => tab.dataset.tabId === id);
  if (matches.length === 0) {
    const prefixed = tabs.filter((tab) => tab.dataset.tabId && id.startsWith(`${tab.dataset.tabId}-`));
    const longest = Math.max(0, ...prefixed.map((tab) => tab.dataset.tabId!.length));
    matches = prefixed.filter((tab) => tab.dataset.tabId!.length === longest);
  }
  const target = matches.sort((a, b) => depth(b) - depth(a))[0];
  if (!target) return false;
  const chain: HTMLButtonElement[] = [target];
  for (let panel = target.closest('[data-tabs]')?.parentElement?.closest<HTMLElement>('[role="tabpanel"]'); panel; panel = panel.parentElement?.closest<HTMLElement>('[role="tabpanel"]')) {
    const owner = panel.closest<HTMLElement>('[data-tabs]');
    const tab = owner && controllers.get(owner)?.tabs.find((t) => t.getAttribute('aria-controls') === panel!.id);
    if (tab) chain.unshift(tab);
  }
  for (const tab of chain) {
    const owner = tab.closest<HTMLElement>('[data-tabs]')!;
    const controller = controllers.get(owner);
    controller?.activate(controller.tabs.indexOf(tab));
  }
  return true;
}

/** Sets a nested sticky bar's offset to the height of the sticky bars above it, and keeps it as they resize. */
function stickUnder(container: HTMLElement): void {
  const lists: HTMLElement[] = [];
  for (let parent = container.parentElement?.closest<HTMLElement>('.tabs--sticky'); parent; parent = parent.parentElement?.closest<HTMLElement>('.tabs--sticky')) {
    const list = parent.querySelector<HTMLElement>(':scope > [role="tablist"]');
    if (list) lists.push(list);
  }
  if (lists.length === 0) return;
  const update = () => container.style.setProperty('--tabs-sticky-offset', `${lists.reduce((sum, list) => sum + list.offsetHeight, 0)}px`);
  update();
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(update);
    for (const list of lists) observer.observe(list);
  }
}

/**
 * Progressively enhances static `[data-tabs]` containers rendered by `Tabs.astro`:
 * reveals the tablist, hides fallback print/no-JS labels and inactive panels, and wires
 * click and keyboard (`ArrowLeft`/`ArrowRight`/`Home`/`End`) switching. A hash-enabled container
 * writes the selected tab's id to the hash and opens the tab the hash names, on load and on `hashchange`.
 */
export function initTabs(root: ParentNode = document): void {
  const containers: HTMLElement[] = [];
  if (root instanceof HTMLElement && root.matches('[data-tabs]')) containers.push(root);
  for (const el of root.querySelectorAll<HTMLElement>('[data-tabs]')) containers.push(el);
  let hashed = false;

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
    const hash = container.hasAttribute('data-tabs-hash');
    hashed ||= hash;

    for (const label of container.querySelectorAll<HTMLElement>('.tabs__fallback-label')) {
      if (label.closest('[data-tabs]') === container) label.hidden = true;
    }

    // Keys move among the tabs in the bar; a tab kept out of it takes no focus.
    const shown = tabs.filter((tab) => !tab.hidden);
    const activate = (index: number, focus = false) => {
      if (index < 0 || index >= tabs.length) return;
      const activeControls = tabs[index]!.getAttribute('aria-controls');
      const focusable = tabs[index]!.hidden ? shown[0] : tabs[index];
      for (let i = 0; i < tabs.length; i++) {
        tabs[i]!.setAttribute('aria-selected', String(i === index));
        tabs[i]!.tabIndex = tabs[i] === focusable ? 0 : -1;
      }
      for (const panel of panels) {
        panel.hidden = panel.id !== activeControls;
      }
      if (focus) tabs[index]!.focus();
    };
    controllers.set(container, { tabs, activate });

    // A choice the reader makes is written to the hash, then opened from it, so a nested row resets to the tab its id names.
    const choose = (index: number, focus: boolean) => {
      activate(index, focus);
      const id = tabs[index]!.dataset.tabId;
      if (!hash || !id) return;
      history.replaceState(null, '', `${location.pathname}${location.search}#${id}`);
      openTabFromHash(id);
    };

    const initial = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    activate(initial >= 0 ? initial : 0, false);

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => choose(index, false));
    });

    tablist.addEventListener('keydown', (event) => {
      const targetTab = (event.target as Element | null)?.closest<HTMLButtonElement>('[role="tab"]');
      const current = targetTab ? shown.indexOf(targetTab) : shown.indexOf(document.activeElement as HTMLButtonElement);
      const fallback = shown.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
      const next = nextTabIndex(current >= 0 ? current : Math.max(0, fallback), shown.length, event.key);
      if (next === undefined) return;
      event.preventDefault();
      choose(tabs.indexOf(shown[next]!), true);
    });

    if (container.classList.contains('tabs--sticky')) stickUnder(container);
  }

  if (!hashed) return;
  if (location.hash) openTabFromHash(location.hash);
  if (!listening) {
    listening = true;
    window.addEventListener('hashchange', () => openTabFromHash(location.hash));
  }
}
