// The rules index (data/<ruleset>/rules.json) and rule link attributes: checks that the build
// emits every primitive, group, and titled prose section across every rules page, that its HTML
// holds no link lists, and that rule links carry their page and anchor attributes.
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { anchorId, ruleKey, rulePaths, ruleNames } from '#lib/rules.ts';
import { loadRegistry, loadRuleset } from '#scripts/validate/schema.ts';
import { validateLibrary } from '#scripts/validate/index.ts';
import { GET } from '#site/pages/data/[ruleset]/rules.json.ts';
import { buildRulesIndex } from '#site/lib/search/rules-index.ts';
import { sectionId } from '#site/lib/entries/accordion.ts';
import { renderMarkdown } from '#site/lib/entries/markdown.ts';

describe('rules index (data/<ruleset>/rules.json)', () => {
  it('emits every primitive, group, and titled prose section across every rules page, with no link lists', async () => {
    const validRoot = join(process.cwd(), 'tests/fixtures/valid');
    const validated = await validateLibrary(validRoot);
    expect(validated.errors).toEqual([]);
    const rulesData = validated.rules.find((r) => r.ruleset === 'dnd-5e-2024');
    expect(rulesData).toBeDefined();

    const names = new Map([
      ...validated.rules.flatMap((data) => [...ruleNames(data)]),
      ...[...validated.entries, ...validated.components].map(({ entry }) => [`${entry.type}/${entry.id}`, entry.name] as [string, string]),
    ]);
    const paths = new Map(validated.rules.flatMap((data) => [...rulePaths(data)]));
    const module = (await loadRuleset('dnd-5e-2024'))?.module;
    const items = buildRulesIndex(rulesData!, await loadRegistry(), names, paths, module);
    expect(items.length).toBeGreaterThan(100);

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

    // The endpoint serves the same index at data/<ruleset>/rules.json.
    const response = await GET({ params: { ruleset: 'dnd-5e-2024' } } as unknown as Parameters<typeof GET>[0]);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    const body = await response.text();
    expect(body.endsWith('\n')).toBe(true);
    expect(JSON.parse(body).length).toBeGreaterThan(100);
  });

  it('links a component to its anchor on its parent page in the served index', async () => {
    // Wild Shape is a component of the Druid class (docs/content-model.md#components): it has no page of its own.
    const response = await GET({ params: { ruleset: 'dnd-5e-2024' } } as unknown as Parameters<typeof GET>[0]);
    const items = JSON.parse(await response.text()) as { id: string; html: string }[];
    const html = items.find((item) => item.id === 'glossary-shape-shifting')!.html;
    expect(html).toContain('href="/ttrpg-library/dnd-5e-2024/class/druid/#class-feature-druid-wild-shape"');
    expect(items.some((item) => item.html.includes('/class-feature/'))).toBe(false);
  });

  it('gives equipment a preview card, with a weapon\'s damage drawn as dice, and nothing else one', async () => {
    const response = await GET({ params: { ruleset: 'dnd-5e-2024' } } as unknown as Parameters<typeof GET>[0]);
    const items = JSON.parse(await response.text()) as { id: string; card?: { keyLine: string; subtitle?: string; summaryHtml?: string; meta: string[]; source: string } }[];
    const card = (id: string) => items.find((item) => item.id === id)?.card;

    const staff = card('equipment-quarterstaff')!;
    expect(staff.keyLine).toBe('Weapon');
    expect(staff.subtitle).toBe('Simple Melee Weapons');
    expect(staff.summaryHtml).toContain('data-die="d6"');
    expect(staff.summaryHtml).toContain('Bludgeoning');
    expect(staff.summaryHtml).toContain('Mastery: Topple');
    expect(staff.meta).toEqual(['4 lb.', '2 SP']);
    expect(staff.source).not.toBe('');

    expect(card('equipment-chain-mail')!.summaryHtml).toContain('AC 16');
    expect(card('equipment-backpack')!.summaryHtml).toContain('30 pounds');
    expect(card('glossary-disadvantage')).toBeUndefined();
    expect(card('condition-grappled')).toBeUndefined();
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
