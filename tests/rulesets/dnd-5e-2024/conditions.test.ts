// dnd-5e-2024 conditions (docs/rulesets.md#conditions): the 15 SRD primitives, condition
// immunities as links, a custom condition, and how each renders.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { validateLibrary } from '../../../scripts/validate/index.ts';
import RulesPage from '../../../site/src/components/rules/RulesPage.astro';
import EntryTemplate from '../../../site/src/components/templates/EntryTemplate.astro';
import { conditionCausedBy, conditionIncludes, conditionIntro } from '../../../site/src/lib/condition.ts';
import { loadLibrary, type Entry } from '../../../site/src/lib/library.ts';
import { renderMarkdown } from '../../../site/src/lib/markdown.ts';
import { rulesContext, rulesData } from '../../../site/src/lib/rules.ts';
import { defenseLines } from '../../../site/src/lib/creature.ts';
import type { CreatureStats } from '../../../rulesets/dnd-5e-2024/types.ts';
import definition from '../../../rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import { FIXTURES, tempLibrary } from '../../helpers.ts';
import { textOf } from '../../site/library-fixtures.ts';

const ROOT = join(import.meta.dirname, '../../..');
const RULES = join(ROOT, 'rulesets/dnd-5e-2024/rules');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));

/** The real rules data, as the site loads it. */
async function realRules() {
  const files: Record<string, unknown> = {};
  for (const file of (await readdir(RULES, { recursive: true })).filter((f) => f.endsWith('.json'))) files[file] = await readJson(join(RULES, file));
  return rulesData(definition, files);
}

const data = await realRules();
const entryOf = async (path: string) => (await readJson(join(ROOT, 'content/dnd-5e-2024', path))) as Entry;
const mired = (await readJson(join(FIXTURES, 'condition/mired.json'))) as Entry;
const airElemental = await entryOf('creature/air-elemental.json');
const contagion = await entryOf('spell/contagion.json');
const all = loadLibrary([airElemental, contagion, mired], [data]);
const ctx = rulesContext(data, all, [data]);
const render = async (component: any, props: Record<string, unknown>) => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: async (Component, p) => ({ html: renderToString(h(Component as any, p as any)) }),
    },
  });
  return (await container.renderToString(component, { props })).replace(/ data-astro-cid-\w+/g, '');
};

describe('the SRD conditions', () => {
  it('are the 15 primitives, on the Conditions page, with no enum or table left', async () => {
    expect(data.primitives.filter((p) => p.type === 'condition').map((p) => p.name).sort()).toEqual([
      'Blinded', 'Charmed', 'Deafened', 'Exhaustion', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible',
      'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious',
    ]);
    expect(data.pages.find((p) => p.id === 'conditions')).toEqual({ id: 'conditions', title: 'Conditions', layout: 'list', blocks: [{ kind: 'primitives', type: 'condition' }] });
    const common = await readJson(join(ROOT, 'rulesets/dnd-5e-2024/schemas/common.schema.json'));
    expect(common.$defs.Condition).toBeUndefined();
  });

  it('word the SRD’s opening sentence from the name and the number of effects', () => {
    const stats = (id: string) => data.primitives.find((p) => p.id === id)!.stats as { effects: { name: string; text: string }[] };
    expect(conditionIntro('Poisoned', stats('poisoned'))).toBe('While you have the Poisoned condition, you experience the following effect.');
    expect(conditionIntro('Blinded', stats('blinded'))).toBe('While you have the Blinded condition, you experience the following effects.');
  });

  it('link the other conditions they name', () => {
    const effects = (id: string) => JSON.stringify(data.primitives.find((p) => p.id === id)!.stats);
    expect(effects('paralyzed')).toContain('You have the {ref:condition/incapacitated} condition.');
    expect(effects('unconscious')).toContain('You have the {ref:condition/incapacitated} and {ref:condition/prone} conditions');
    expect(effects('petrified')).toContain('{ref:glossary/immunity} to the {ref:condition/poisoned} condition.');
  });

  it('derives included conditions for all 15 SRD conditions without mistaking Petrified poison immunity', () => {
    const includesOf = (id: string) =>
      conditionIncludes(data.primitives.find((p) => p.type === 'condition' && p.id === id)!.stats as { effects: { name: string; text: string }[] });
    const expected: Record<string, string[]> = {
      blinded: [],
      charmed: [],
      deafened: [],
      exhaustion: [],
      frightened: [],
      grappled: [],
      incapacitated: [],
      invisible: [],
      paralyzed: ['incapacitated'],
      petrified: ['incapacitated'],
      poisoned: [],
      prone: [],
      restrained: [],
      stunned: ['incapacitated'],
      unconscious: ['incapacitated', 'prone'],
    };
    for (const [id, want] of Object.entries(expected)) expect(includesOf(id), id).toEqual(want);
    expect(includesOf('petrified')).not.toContain('poisoned');
  });
});

describe('conditionCausedBy', () => {
  it('excludes immunities and rule-to-rule refs, deduplicates per entry, buckets by type, and exposes immune creature counts', () => {
    const poisoned = conditionCausedBy('poisoned', ctx);
    expect(poisoned.immuneCreatureCount).toBe(1);
    expect(poisoned.immuneUrl).toBe('dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/poisoned');
    expect(poisoned.total).toBe(2);
    expect(poisoned.buckets).toEqual([
      {
        label: 'Spells',
        type: 'spell',
        entries: [
          expect.objectContaining({
            key: 'spell/contagion',
            name: 'Contagion',
            path: 'dnd-5e-2024/spell/contagion/',
            type: 'spell',
            official: true,
            keyLine: 'Level 5 Necromancy',
          }),
        ],
      },
      {
        label: 'Equipment',
        type: 'equipment',
        entries: [
          expect.objectContaining({
            key: 'equipment/antitoxin',
            name: 'Antitoxin',
            path: 'dnd-5e-2024/rules/adventuring-gear/#equipment-antitoxin',
            type: 'equipment',
            official: true,
          }),
        ],
      },
    ]);

    // Rule-to-rule refs (Paralyzed/Petrified/Stunned/Unconscious -> Incapacitated; Mired -> Restrained) are excluded.
    const incKeys = conditionCausedBy('incapacitated', ctx).buckets.flatMap((b) => b.entries.map((e) => e.key));
    expect(incKeys.some((k) => k.startsWith('condition/') || k.startsWith('glossary/'))).toBe(false);
    const resKeys = conditionCausedBy('restrained', ctx).buckets.flatMap((b) => b.entries.map((e) => e.key));
    expect(resKeys).not.toContain('condition/mired');
  });

  it('deduplicates repeated refs from the same entry, filters immuneCreatures to creature entries, and sorts official before homebrew', () => {
    const customCtx = {
      data,
      targets: new Map([
        ['creature/alpha-beast', { type: 'creature', name: 'Alpha Beast', path: 'dnd-5e-2024/creature/alpha-beast/', official: false, sourceName: 'Homebrew' }],
        ['creature/zebra-fiend', { type: 'creature', name: 'Zebra Fiend', path: 'dnd-5e-2024/creature/zebra-fiend/', official: true, keyLine: 'CR 3 · Fiend' }],
        ['class-feature/monk-strike', { type: 'class-feature', name: 'Monk › Stunning Strike', path: 'dnd-5e-2024/class/monk/#class-feature-monk-strike', official: true }],
        ['character/immune-hero', { type: 'character', name: 'Immune Hero', path: 'dnd-5e-2024/character/immune-hero/', official: false }],
      ]),
      links: new Map([
        [
          'condition/stunned',
          {
            refs: [],
            refBy: [
              { path: 'stats.immunities.conditions[0]', key: 'creature/immune-golem' },
              { path: 'stats.immunities.conditions[0]', key: 'character/immune-hero' },
              { path: 'stats.actions[0].onHit', key: 'creature/alpha-beast' },
              { path: 'stats.actions[1].onHit', key: 'creature/alpha-beast' },
              { path: 'stats.actions[0].onFailure', key: 'creature/zebra-fiend' },
              { path: 'stats.text', key: 'class-feature/monk-strike' },
              { path: 'stats.effects[0].text', key: 'condition/other' },
              { path: 'stats.text', key: 'glossary/stun' },
            ],
          },
        ],
      ]),
    };

    const result = conditionCausedBy('stunned', customCtx);
    expect(result.immuneCreatureCount).toBe(1);
    expect(result.total).toBe(3);
    expect(result.buckets.map((b) => [b.label, b.type])).toEqual([
      ['Creatures', 'creature'],
      ['Class features', 'class'],
    ]);
    expect(result.buckets[0]!.entries.map((e) => e.name)).toEqual(['Zebra Fiend', 'Alpha Beast']);
  });
});

describe('the Conditions page', () => {
  it('anchors every condition in noscript fallback, mounts ConditionsList, keeps Extensions below, and leaves Glossary unchanged', async () => {
    const html = await render(RulesPage, { ctx, page: data.pages.find((p) => p.id === 'conditions') });
    expect(html).toContain('<astro-island');
    expect(html).toContain('<noscript>');
    expect(html).not.toContain('class="rules-toc"');
    for (const p of data.primitives.filter((p) => p.type === 'condition')) expect(html).toContain(`id="condition-${p.id}"`);
    const text = textOf(html);
    expect(text).toContain(
      'Poisoned While you have the Poisoned condition, you experience the following effect. Ability Checks and Attacks Affected. You have Disadvantage on attack rolls and ability checks.',
    );
    expect(html).toMatch(/id="condition-poisoned"[\s\S]*Immune creatures[\s\S]*Air Elemental[\s\S]*Referenced by[\s\S]*Contagion/);
    expect(html).toMatch(/id="condition-incapacitated"[\s\S]*Referenced by[\s\S]*href="\/dnd-5e-2024\/rules\/conditions\/#condition-paralyzed">Paralyzed/);
    expect(html).toMatch(/<\/noscript>[\s\S]*Extensions[\s\S]*href="\/dnd-5e-2024\/condition\/mired\/">Mired<\/a>/);

    // Glossary keeps its standard sections layout and TOC sidebar unchanged
    const glossaryHtml = await render(RulesPage, { ctx, page: data.pages.find((p) => p.id === 'glossary') });
    expect(glossaryHtml).toContain('class="rules-toc"');
    expect(glossaryHtml).not.toContain('<astro-island');
    expect(glossaryHtml).not.toContain('<noscript>');
  });
});

describe('condition links', () => {
  it('make a creature’s condition immunities links to the Conditions page (creature/air-elemental)', async () => {
    const s = airElemental.stats as CreatureStats;
    expect(s.immunities?.conditions?.[0]).toEqual({ ref: 'condition/exhaustion' });
    const [line] = defenseLines(s).filter((l) => l.label === 'Immunities');
    const html = renderMarkdown(line!.value, { names: ctx.names, ruleset: 'dnd-5e-2024', paths: ctx.paths });
    expect(textOf(html).trim()).toBe('Poison, Thunder; Exhaustion, Grappled, Paralyzed, Petrified, Poisoned, Prone, Restrained, Unconscious');
    expect(html).toContain('<a class="ref-link" href="/dnd-5e-2024/rules/conditions/#condition-exhaustion">Exhaustion</a>');
  });

  it('read the SRD text word for word in rules text (spell/contagion)', () => {
    const html = renderMarkdown((contagion.stats as { effect: string }).effect, { names: ctx.names, ruleset: 'dnd-5e-2024', paths: ctx.paths });
    expect(textOf(html)).toContain('have the Poisoned condition. Also, choose one ability when you cast the spell. While Poisoned, the target');
    expect(html).toContain('href="/dnd-5e-2024/rules/conditions/#condition-poisoned">Poisoned</a>');
  });

  it('resolve in the validator, with the condition immunity label', async () => {
    const hound = await readJson(join(FIXTURES, 'library/valid/dnd-5e-2024/creature/cinder-hound.json'));
    hound.stats.immunities = { conditions: [{ ref: 'condition/charmed', note: 'with Mind Blank' }, { ref: 'condition/sleepy' }] };
    const { content } = await tempLibrary([hound, mired]);
    const { errors } = await validateLibrary(content);
    expect(errors.map((e) => e.message)).toEqual(['stats.immunities.conditions[1]: ref "condition/sleepy" does not resolve: no condition has id "sleepy"']);
  });

  it('take only condition keys', async () => {
    const hound = await readJson(join(FIXTURES, 'library/valid/dnd-5e-2024/creature/cinder-hound.json'));
    hound.stats.immunities = { conditions: [{ ref: 'spell/frost-lance' }, 'poisoned'] };
    const { content } = await tempLibrary([hound]);
    const messages = (await validateLibrary(content)).errors.map((e) => e.message);
    expect(messages).toContain('stats.immunities.conditions[0].ref: must match pattern "^condition/[a-z0-9]+(-[a-z0-9]+)*$"');
    expect(messages).toContain('stats.immunities.conditions[1]: must be object');
  });
});

describe('a custom condition', () => {
  it('validates as an extension', async () => {
    const { content } = await tempLibrary([mired]);
    const result = await validateLibrary(content);
    expect(result.errors).toEqual([]);
    expect(result.entries.find((e) => e.entry.id === 'mired')?.refs).toEqual([{ path: 'stats.effects[1].text', key: 'condition/restrained' }]);
  });

  it('renders as a card with the SRD’s opening sentence and its effects', async () => {
    const loaded = all.find(({ entry }) => entry.id === 'mired')!;
    const html = await render(EntryTemplate, { entry: loaded.entry, derived: loaded.derived, names: ctx.names, paths: ctx.paths });
    expect(textOf(html)).toContain(
      'Mired Condition While you have the Mired condition, you experience the following effects. Slowed. Your Speed is halved. Unsteady.',
    );
    expect(html).toContain('href="/dnd-5e-2024/rules/conditions/#condition-restrained">Restrained</a>');
  });
});
