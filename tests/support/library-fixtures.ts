// The example fixture library, derived and linked as the site loads content.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { entryNames, loadLibrary, refTargets, type Entry, type LoadedEntry } from '#site/lib/data/library.ts';
import { FIXTURES } from '#tests/support/helpers.ts';

export async function fixtureLibrary() {
  const root = join(FIXTURES, 'library/valid');
  const files = (await readdir(root, { recursive: true })).filter((f) => f.endsWith('.json'));
  const entries = await Promise.all(files.map(async (f) => JSON.parse(await readFile(join(root, f), 'utf8')) as Entry));
  const all = loadLibrary(entries);
  const byId = (id: string): LoadedEntry => all.find(({ entry }) => entry.id === id)!;
  return { all, byId, names: entryNames(all), targets: refTargets(all) };
}

/** Text of rendered HTML: tags dropped, whitespace collapsed. */
/** An accordion page's markup without its table of contents (docs/site/rules.md#accordion-pages). */
export const withoutContents = (html: string): string =>
  html.replace(/<nav class="page-contents page-contents--box"[\s\S]*?<\/nav>/, '').replace(/<aside class="rules-toc"[\s\S]*?<\/aside>/, '');

export const textOf = (html: string): string =>
  html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,;:)])/g, '$1').replace(/\( /g, '(');
