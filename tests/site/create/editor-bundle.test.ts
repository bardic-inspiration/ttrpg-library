// The editor's weight (docs/architecture.md, P11): ProseMirror ships only to the pages that edit text, never to a detail or type page.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dist = join(process.cwd(), 'site', 'dist');
const pages = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === '_astro' || name === 'data') return [];
    return statSync(path).isDirectory() ? pages(path) : name.endsWith('.html') ? [path] : [];
  });

describe.skipIf(!existsSync(join(dist, '_astro')))('the built site', () => {
  it('loads the editor only on the style guide and create pages', () => {
    const chunks = readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.js'));
    const editor = chunks.filter((f) => readFileSync(join(dist, '_astro', f), 'utf8').includes('prosemirror-tables') || /\.ProseMirror|ProseMirror-selectednode/.test(readFileSync(join(dist, '_astro', f), 'utf8')));
    expect(editor.length).toBeGreaterThan(0);
    const offenders = pages(dist).filter((page) => {
      const rel = page.slice(dist.length);
      if (rel.includes('/styleguide/') || rel.includes('/create/')) return false;
      const html = readFileSync(page, 'utf8');
      return editor.some((chunk) => html.includes(chunk));
    });
    expect(offenders).toEqual([]);
  });
});
