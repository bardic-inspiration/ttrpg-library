// Lines and helpers for the detail page (docs/site.md#detail-page): provenance, hero eyebrow and
// subtitle extraction, and Copy link. Source issues aren't shown: an entry page links nothing on
// GitHub outside the contents sidebar's foot.

import licenses from '../../../config/licenses.json' with { type: 'json' };
import type { Licenses } from '../../../lib/licenses.ts';
import type { Entry } from './library.ts';
import { showToast } from './toast.ts';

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

/** The hero's eyebrow: the type's label and its key line, without repeating the type's label. */
export const entryEyebrow = (typeLabel: string, keyLine: string): string =>
  !keyLine || keyLine === typeLabel ? typeLabel : `${typeLabel} · ${keyLine}`;

const NAME_HEADER = /<header class="statblock-header"[^>]*>([\s\S]*?)<\/header>/;
const SUBTITLE = /<p class="statblock-header__subtitle"[^>]*>([\s\S]*?)<\/p>/;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

/** Strips tags and decodes HTML entities to compare a rendered subtitle against plain strings. */
const plainHtml = (html: string): string =>
  html
    .replace(/<[^>]*>/g, '')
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

/** The hero's subtitle HTML when it says more than the type's label and isn't the summary. */
export function heroSubtitle(subtitleHtml: string | undefined, typeLabel: string, summary: string): string | undefined {
  if (!subtitleHtml) return undefined;
  const plain = plainHtml(subtitleHtml);
  if (!plain || plain === typeLabel || plain === summary.trim()) return undefined;
  return subtitleHtml;
}

/** Copies the page's URL to the clipboard and confirms or reports refusal in the toast. */
export async function copyLink(
  href: string = typeof location === 'undefined' ? '' : location.href,
  clipboard: { writeText(text: string): Promise<void> } | undefined = typeof navigator === 'undefined' ? undefined : navigator.clipboard,
  toast: (message: string) => void = showToast,
): Promise<boolean> {
  if (!clipboard?.writeText) {
    toast("Copying isn't allowed here");
    return false;
  }
  try {
    await clipboard.writeText(href);
    toast('Link copied');
    return true;
  } catch {
    toast("Copying isn't allowed here");
    return false;
  }
}

