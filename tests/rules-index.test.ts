// The rules index (data/<ruleset>/rules.json) and rule link attributes: checks that the build
// emits every primitive, group, and titled prose section across every rules page, that its HTML
// holds no link lists, and that rule links carry their page and anchor attributes.
import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { anchorId, ruleKey } from '../lib/rules.ts';
import { buildIndex, writeIndex } from '../scripts/build-index/index.ts';
import { validateLibrary } from '../scripts/validate/index.ts';
import { sectionId } from '../site/src/lib/accordion.ts';
import { renderMarkdown } from '../site/src/lib/markdown.ts';

describe('rules index (data/<ruleset>/rules.json)', () => {
  it('emits every primitive, group, and titled prose section across every rules page, with no link lists', async () => {
    const validRoot = join(process.cwd(), 'tests/fixtures/valid');
    const result = await buildIndex(validRoot);
    expect(result.errors).toEqual([]);

    const items = result.rulesIndex.get('dnd-5e-2024');
    expect(items).toBeDefined();
    expect(items!.length).toBeGreaterThan(100);

    const validated = await validateLibrary(validRoot);
    const rulesData = validated.rules.find((r) => r.ruleset === 'dnd-5e-2024');
    expect(rulesData).toBeDefined();

    const byKey = new Map(items!.map((item) => [`${item.page}#${item.id}`, item]));

    // Every primitive is indexed on its page.
    for (const primitive of rulesData!.primitives) {
      const id = anchorId(ruleKey(primitive));
      const found = items!.find((item) => item.id === id);
      expect(found, `missing primitive ${primitive.type}/${primitive.id}`).toBeDefined();
      expect(found!.html.length).toBeGreaterThan(0);
    }

    // Every group is indexed on its page.
    for (const tree of rulesData!.groups.values()) {
      // A union has no section of its own, so it isn't indexed.
      for (const group of tree.groups.filter((g) => !g.union)) {
        const id = anchorId(ruleKey({ type: tree.type, id: group.id }));
        const found = items!.find((item) => item.id === id);
        expect(found, `missing group ${tree.type}/${group.id}`).toBeDefined();
      }
    }

    // Every titled top-level prose section is indexed on its page.
    for (const page of rulesData!.pages) {
      for (const block of page.blocks) {
        if (block.kind === 'prose' && block.title) {
          const id = sectionId(block.title);
          expect(byKey.get(`${page.id}#${id}`), `missing prose section ${page.id}#${id}`).toBeDefined();
        }
      }
    }

    // Spot check specific rules and verify no link lists are included.
    const disadvantage = byKey.get('glossary#glossary-disadvantage');
    expect(disadvantage).toBeDefined();
    expect(disadvantage!.pageTitle).toBe('Glossary');
    expect(disadvantage!.html).toContain('/rules/glossary/#glossary-d20-test');

    const grappled = byKey.get('conditions#condition-grappled');
    expect(grappled).toBeDefined();
    expect(grappled!.title).toBe('Grappled');
    expect(grappled!.html).toContain('condition-effects');

    for (const item of items!) {
      expect(item.html).not.toContain('rule-links');
      expect(item.html).not.toContain('rule-links__homebrew');
    }

    // writeIndex writes data/<ruleset>/rules.json to disk.
    const out = await mkdtemp(join(tmpdir(), 'rules-index-'));
    try {
      await writeIndex(validRoot, out, result);
      const written = JSON.parse(await readFile(join(out, 'data/dnd-5e-2024/rules.json'), 'utf8'));
      expect(written).toEqual(items);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });

  it('renders rule links with their page and anchor in href, and entry links to their detail page', () => {
    const names = new Map([
      ['glossary/disadvantage', 'Disadvantage'],
      ['spell/fireball', 'Fireball'],
    ]);
    const paths = new Map([['glossary/disadvantage', 'dnd-5e-2024/rules/glossary/#glossary-disadvantage']]);
    const html = renderMarkdown('Has {ref:glossary/disadvantage} against {ref:spell/fireball}.', {
      names,
      ruleset: 'dnd-5e-2024',
      paths,
      base: '/ttrpg-library/',
    });
    expect(html).toContain('<a class="ref-link" href="/ttrpg-library/dnd-5e-2024/rules/glossary/#glossary-disadvantage">Disadvantage</a>');
    expect(html).toContain('<a class="ref-link" href="/ttrpg-library/dnd-5e-2024/spell/fireball/">Fireball</a>');
  });
});
