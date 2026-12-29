// Accordion pages and rules pages (docs/site/rules.md#accordion-pages): the ids of sections that aren't
// a primitive or a component, the structured summary's items, and the step that opens the
// accordions around a link's target.

/**
 * One line of a page's structured summary: a link to a section's id, or a label alone that groups
 * the lines under it (a class's "Level 1"), with the sections nested in it.
 */
export interface TocItem {
  id?: string;
  /** A link to another page, for a line that isn't a section here (a module's contained arrangements). */
  href?: string;
  label: string;
  /** The rail marks its link as the reader's current section. */
  current?: boolean;
  children?: TocItem[];
}

/** The item's children read as one run of links after its label: they nest nothing themselves. */
export const isRun = (item: TocItem): boolean =>
  (item.children?.length ?? 0) > 0 && item.children!.every((child) => !child.children?.length);

/**
 * A page's structured summary, sorted into blocks by the shape of its items: consecutive items
 * with nothing nested are one bulleted list of links; a group whose lines nest links of their own
 * (a class's features by level) is a numbered list; a group of plain links (an option list) is a
 * run of chips.
 */
export type TocBlock =
  | { kind: 'links'; items: TocItem[] }
  | { kind: 'levels'; heading: TocItem; rows: TocItem[] }
  | { kind: 'chips'; heading: TocItem; items: TocItem[] };

export function tocBlocks(items: TocItem[]): TocBlock[] {
  const blocks: TocBlock[] = [];
  for (const item of items) {
    const children = item.children ?? [];
    if (children.length === 0) {
      const last = blocks.at(-1);
      if (last?.kind === 'links') last.items.push(item);
      else blocks.push({ kind: 'links', items: [item] });
    } else if (children.some((child) => (child.children?.length ?? 0) > 0)) {
      blocks.push({ kind: 'levels', heading: item, rows: children });
    } else {
      blocks.push({ kind: 'chips', heading: item, items: children });
    }
  }
  return blocks;
}

/** The mark in a numbered line's gutter: the number in its label ("Level 12" gives "12"), else the label. */
export const tocMark = (label: string): string => /\d+/.exec(label)?.[0] ?? label;

/**
 * The anchor of a titled section that isn't a primitive, group, or component: `section-<slug>`.
 * The prefix keeps it apart from the `<type>-<id>` anchors.
 */
export const sectionId = (title: string): string =>
  `section-${title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;

/** The parts of an element `openAround` reads, so it runs on a stand-in outside a browser. */
interface Node {
  tagName: string;
  open?: boolean;
  parentElement: Node | null;
}

/** Opens the element, when it is an accordion, and every accordion it sits in. */
export function openAround(element: Node | null): void {
  for (let node = element; node; node = node.parentElement) {
    if (node.tagName === 'DETAILS') node.open = true;
  }
}

/** Browser print includes every rules section. Restore the reader's own disclosure choices afterwards. */
export function initAccordionPrint(): void {
  const closed = new Set<HTMLDetailsElement>();
  addEventListener('beforeprint', () => {
    for (const section of document.querySelectorAll<HTMLDetailsElement>('details.accordion:not([open])')) {
      closed.add(section);
      section.open = true;
    }
  });
  addEventListener('afterprint', () => {
    for (const section of closed) section.open = false;
    closed.clear();
  });
}
