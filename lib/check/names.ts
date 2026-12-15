// Name checks (docs/content-model.md#ids-and-names, docs/content-model.md#srd-and-custom-entries), shared by the validator,
// the import, and the create forms. Node-free.

import { foldDiacritics } from '#lib/text.ts';

/** Lowercased, ASCII-folded, with everything but letters and digits removed. */
export function normalizeName(name: string): string {
  return foldDiacritics(name).toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/** The manifest's names under `entries`, `components`, and `rules`, any type, lowercased (rulesets/<ruleset>/srd-manifest.json). */
export function srdNamesOf(manifest: Partial<Record<'entries' | 'components' | 'rules', { name: string }[]>>): Set<string> {
  return new Set([...(manifest.entries ?? []), ...(manifest.components ?? []), ...(manifest.rules ?? [])].map((r) => r.name.toLowerCase()));
}

/** Whether a custom entry called `name` takes an SRD name (case-insensitive); an official entry may. */
export const takesSrdName = (name: string, srdNames: ReadonlySet<string>): boolean => srdNames.has(name.toLowerCase());

/** The error for a custom entry that takes an SRD name. */
export const SRD_NAME_MESSAGE = (name: string): string =>
  `name: "${name}" is an SRD name; a custom entry can't reuse one (docs/content-model.md#srd-and-custom-entries)`;

/** A name as an id: lowercase words joined by hyphens, without punctuation (docs/content-model.md#ids-and-names). */
export const slug = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
