// Lines and helpers for the detail page (docs/site/detail.md#detail-page): provenance, hero eyebrow and
// subtitle extraction, and Copy link. Source issues aren't shown: an entry page links nothing on
// GitHub outside the contents sidebar's foot.

import licenses from '#config/licenses.json' with { type: 'json' };
import type { Licenses } from '#lib/licenses.ts';
import { sectionId, type TocItem } from '../entries/accordion.ts';
import { fold } from '#lib/text.ts';
import { present } from '../entries/display.ts';
import { renderMarkdown, type TextRefs } from '../entries/markdown.ts';
import { sectionHeadingHtml } from '../shared/section-heading.ts';
import type { Entry } from '../data/library.ts';

export interface Provenance {
  createdAt: string;
  updatedAt?: string;
  /** An imported entry's credit (docs/content-model.md#meta): the author, the source, and the license by name. */
  credit?: { author: string; source: string; license: string; licenseUrl: string };
}

export const provenance = (entry: Entry): Provenance => ({
  createdAt: entry.meta.createdAt,
  ...(entry.meta.updatedAt ? { updatedAt: entry.meta.updatedAt } : {}),
  ...(entry.meta.source.license ? { credit: creditOf(entry.meta.source.license) } : {}),
});

function creditOf({ id, author, url }: { id: string; author: string; url: string }): NonNullable<Provenance['credit']> {
  const license = (licenses as Licenses).licenses[id];
  return { author, source: url, license: license?.name ?? id, licenseUrl: license?.url ?? url };
}

/** A text's words and numbers, folded, each without a plural `s`, so "Levels 7" is said by a "Level" of 7. */
const wordsOf = (text: string): string[] => (fold(text).match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => word.replace(/(?<=\p{L}{2})s$/u, ''));

/**
 * The hero's eyebrow: the type's label, then each part of its key line that the hero doesn't already
 * say in `said` (its subtitle, band, and foot, as HTML), so a fact shows once.
 */
export function heroEyebrow(typeLabel: string, keyLine: string, said: string[] = []): string {
  const words = new Set([typeLabel, ...said.map((html) => plainHtml(html, ' '))].flatMap(wordsOf));
  const parts = keyLine.split(' · ').filter((part) => wordsOf(part).some((word) => !words.has(word)));
  return [typeLabel, ...parts].join(' · ');
}

const NAME_HEADER = /<header class="statblock-header"[^>]*>([\s\S]*?)<\/header>/;
const SUBTITLE = /<p class="statblock-header__subtitle"[^>]*>([\s\S]*?)<\/p>/;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

/** Strips tags and decodes HTML entities to compare a rendered subtitle against plain strings. */
const plainHtml = (html: string, tag = ''): string =>
  html
    .replace(/<[^>]*>/g, tag)
    .replace(/&(amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e)
    .trim();

/**
 * Splits the first stat-block header out of rendered template markup: returns its subtitle HTML
 * (keeping any inline links) and the markup without that header. Later headers, such as an embedded
 * stat block's or card's, stay intact.
 */
export function splitNameHeader(html: string): { subtitle?: string; body: string } {
  const match = NAME_HEADER.exec(html);
  if (!match) return { body: html };
  const subtitle = SUBTITLE.exec(match[1] ?? '')?.[1]?.trim();
  const body = html.slice(0, match.index) + html.slice(match.index + match[0].length);
  return subtitle ? { subtitle, body } : { body };
}

/** One top-level body section heading for the margin's "On this page" list. */
export interface PageHeading {
  id: string;
  label: string;
}

const ENCLOSING_ID = /<(?:section|details)\b[^>]*\bid="([^"]+)"[^>]*>(?:\s*<summary\b[^>]*>(?:\s*<span\b[^>]*><\/span>)?\s*)?$/;

/**
 * Extracts every `<h2>` heading from rendered detail-body HTML and ensures each has a reachable
 * anchor: reusing an existing `id` on the `<h2>` or its immediately enclosing `<section>` or
 * `<details>`, or injecting a unique `section-<slug>` `id` onto the `<h2>`.
 */
export function bodyHeadings(html: string): { body: string; headings: PageHeading[] } {
  const taken = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!));
  const headings: PageHeading[] = [];
  const body = html.replace(/<h2(\b[^>]*)>([\s\S]*?)<\/h2>/g, (full, attrs: string, inner: string, offset: number) => {
    const label = plainHtml(inner);
    if (!label) return full;
    const ownId = /\bid="([^"]+)"/.exec(attrs)?.[1];
    if (ownId) {
      headings.push({ id: ownId, label });
      return full;
    }
    const parentId = ENCLOSING_ID.exec(html.slice(Math.max(0, offset - 320), offset))?.[1];
    if (parentId) {
      headings.push({ id: parentId, label });
      return full;
    }
    const base = sectionId(label);
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    headings.push({ id, label });
    return `<h2 id="${id}"${attrs}>${inner}</h2>`;
  });
  return { body, headings };
}

/**
 * The template's links include features inside accordions and arrangements on other pages.
 * Keep those links in order, then add any remaining headings, including Lore and Reviews.
 * A Library card's title and the part that holds it are the same stop in the timeline.
 */
export function entryContents(headings: PageHeading[], structured: TocItem[]): TocItem[] {
  if (structured.length === 0) return headings.length >= 2 ? headings : [];
  const ids = new Set<string>();
  const titles = new Set<string>();
  const visit = (items: TocItem[]) => {
    for (const item of items) {
      if (item.id) ids.add(item.id);
      titles.add(item.label);
      if (item.children) visit(item.children);
    }
  };
  visit(structured);
  return [...structured, ...headings.filter(({ id, label }) => !ids.has(id) && !(id.startsWith('card-') && titles.has(label)))];
}

/** The hero's subtitle HTML when it says more than the type's label and isn't the summary. */
export function heroSubtitle(subtitleHtml: string | undefined, typeLabel: string, summary: string): string | undefined {
  if (!subtitleHtml) return undefined;
  const plain = plainHtml(subtitleHtml);
  if (!plain || plain === typeLabel || plain === summary.trim()) return undefined;
  return subtitleHtml;
}

/**
 * Collapses margin link rows marked `[data-overflow]` and reveals each section's "Show all <n>"
 * button; clicking it unhides the rest of that section and moves focus to the first revealed link.
 */
export function initMarginMore(root: ParentNode): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-margin-more]')) {
    const section = button.closest('[role="tabpanel"], .entry-margin__section');
    const overflow = section ? [...section.querySelectorAll<HTMLElement>('[data-overflow]')] : [];
    if (overflow.length === 0) continue;
    for (const item of overflow) item.hidden = true;
    button.hidden = false;
    button.addEventListener('click', () => {
      for (const item of overflow) item.hidden = false;
      button.hidden = true;
      overflow[0]?.querySelector<HTMLElement>('a[href]')?.focus();
    });
  }
}


/** The lore section of a detail page's body, as HTML; empty when the entry has no description. */
/** The id of a detail page's Lore heading, the target of its hero's "Lore" link. */
export const LORE_ID = 'lore-heading';

export function loreHtml(entry: Pick<Entry, 'description' | 'ruleset'>, refs: TextRefs): string {
  if (!present(entry.description)) return '';
  return `<section class="entry-detail__lore" aria-labelledby="${LORE_ID}">${sectionHeadingHtml(2, LORE_ID, 'Lore', true)}<div class="lore">${renderMarkdown(entry.description, refs)}</div></section>`;
}
