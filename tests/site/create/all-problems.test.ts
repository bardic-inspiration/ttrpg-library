// The create page shows every problem from the first edit, in a player's words (docs/site/create.md#problems).
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { runChecks } from '#lib/check/index.ts';
import { objectRefs } from '#lib/refs.ts';
import type { Registry } from '#lib/registry.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { changed, type Opened } from '../../../scripts/evaluate-create/perturb.ts';
import Margin from '#site/components/create/page/Margin.tsx';
import { problemText } from '#site/components/create/problem-text.ts';
import { draftPath, draftProblems } from '#site/lib/create/problems.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { prune } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';
import { changeGroup, withProperty } from '#site/rulesets/dnd-5e-2024/forms/equipment.ts';
import { rulesetModule, type Entry } from '#site/lib/data/library.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const context = () => contextFromBundle(checkBundle(), rulesetModule(RULESET), registryJson as unknown as Registry, new Set());
const entryAt = (key: string) => read('content', RULESET, ...`${key}.json`.split('/')) as Entry;
/** A library entry's components, such as a class's features. */
const partsOf = (entry: Entry): Entry[] =>
  objectRefs(entry.stats)
    .filter(({ ref }) => /^(class-feature|class-option|species-trait)\//.test(ref))
    .map(({ ref }) => entryAt(ref));
/** A library entry as a copy opens it: homebrew, under a name of its own. */
const copyOf = (key: string, author = 'Someone'): Entry => {
  const entry = entryAt(key);
  return { ...entry, author, name: `Mossfire ${entry.name}`, meta: { ...entry.meta, source: { kind: 'user' } } } as Entry;
};
const withStats = (entry: Entry, stats: object): Entry => ({ ...entry, stats: { ...(entry.stats as object), ...stats } });
const messages = (entry: Entry, options = {}) => draftProblems(entry, context(), [], [], [], { full: true, ...options }).map((i) => i.message);

const META = (type: string) => ({ ruleset: RULESET, type, id: 'blank', author: '', meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } } });
/** A new entry of `type`, as the page first checks it. */
function blankProblems(type: string) {
  const form = forms[type]!;
  const draft = form.blank!();
  const parts = (form.components ?? []).flatMap((spec) => spec.toEntries((draft.components?.[spec.type] ?? []) as never, META(type)));
  return draftProblems(form.toEntry(draft, META(type)), context(), [], parts, [], { full: true });
}

describe('every check at once', () => {
  it('reads the stats past an empty Author', () => {
    const troll = withStats(copyOf('creature/troll', ''), { hitDice: 2.7 });
    expect(messages(troll)).toContain('stats.hitDice: must be integer');
    expect(messages(troll, { full: false }).join('\n')).not.toContain('hitDice');
  });

  it('runs the ruleset’s checks past a failed schema, and names one mistake once', () => {
    const bolt = withStats(copyOf('spell/fire-bolt'), { effect: '', duration: { kind: 'instantaneous', concentration: true } });
    expect(messages(bolt)).toEqual([expect.stringMatching(/^stats\.effect: /), expect.stringMatching(/^stats\.duration\.concentration: /)]);
    const slow = withStats(copyOf('species/goliath'), { speed: 'fast' });
    expect(messages(slow).filter((m) => m.startsWith('stats.speed'))).toHaveLength(1);
  });

  it('takes nothing from a ruleset check that can’t read half-filled stats', () => {
    const troll = withStats(copyOf('creature/troll'), { abilities: undefined });
    expect(messages(troll)).toEqual([expect.stringContaining('"abilities"')]);
  });

  it('gives the library’s entries no new error', () => {
    const checks = context();
    const root = join(process.cwd(), 'content', RULESET);
    let seen = 0;
    for (const type of Object.keys(forms)) {
      for (const file of readdirSync(join(root, type))) {
        if (!file.endsWith('.json') || file.endsWith('.components.json') || !existsSync(join(root, type, file))) continue;
        const entry = read('content', RULESET, type, file) as Entry;
        const errors = (full: boolean) => runChecks(entry, checks, { full }).issues.filter((i) => i.level === 'error');
        expect(errors(true), `${type}/${file}`).toEqual(errors(false));
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('lists what a blank form is missing, and nothing a blank value sets off', () => {
    for (const type of Object.keys(forms)) {
      if (!forms[type]!.blank) continue;
      for (const issue of blankProblems(type)) {
        // Each is a schema's: no `stats.<path>:` sentence of the ruleset's, and no note.
        expect(issue.message, type).toMatch(/: (must NOT have|must match|missing required key)/);
        expect(issue.level, type).toBe('error');
      }
    }
    expect(blankProblems('feat').filter((i) => i.message.startsWith('stats'))).toHaveLength(1);
  });

  it('says a Ranged weapon has neither Ammunition nor Thrown before the rest of the entry is filled in', () => {
    const form = forms.equipment!;
    const draft = form.blank!();
    const ranged = changeGroup(draft.stats as never, 'martial-ranged-weapons');
    const stats = { ...ranged, weapon: withProperty(ranged.weapon!, 'ammunition', false) };
    const found = draftProblems(form.toEntry({ ...draft, stats }, META('equipment')), context(), [], [], [], { full: true });
    expect(found.filter((i) => i.level === 'warning').map((i) => i.message)).toEqual([expect.stringContaining('a Ranged weapon needs Ammunition or Thrown')]);
  });

  it('finds a creature’s spell typed as text that the library holds', () => {
    const troll = withStats(copyOf('creature/troll'), { spellcasting: { ability: 'int', atWill: ['Fireball'] } });
    const named = (type: string, name: string) => (type === 'spell' && name === 'Fireball' ? 'spell/fireball' : undefined);
    const found = messages(troll, { named }).find((m) => m.startsWith('stats.spellcasting.atWill[0]'))!;
    expect(problemText(found)).toBe('Spellcasting at will 1: "Fireball" is in the library: pick it from the search to link it');
  });
});

describe('a problem’s item', () => {
  it('is counted past the blank items a save leaves out', () => {
    const draft = { effects: [{ name: '', text: '' }, { name: 'Slow', text: '' }] };
    const entry = { effects: [{ name: 'Slow' }] };
    expect(draftPath('stats.effects[0].text: missing', draft, entry, (item) => prune(item) !== undefined)).toBe('stats.effects[1].text: missing');
  });
});

describe('a player’s words', () => {
  const stats = { sizes: [{ size: 'medium' }], actions: [{ name: 'Bite' }, { name: 'Rend' }], effects: [{ name: 'Slow' }] };
  const derived = { actions: [{}, { attackBonus: 9 }] } as never;
  it.each([
    ['stats.sizes[0]: missing required key "height"', 'Size: add a height'],
    ['name: must NOT have fewer than 1 characters', 'Name: fill this in'],
    ['stats.training.start: must NOT have fewer than 1 properties', 'Armor and weapons: choose at least one'],
    ['stats.actions[1].adjust: Rend adjusted by 2; confirm the deviation', 'Rend: attack bonus is 2 above the rules\' +7. Leave it if you mean it.'],
    ['stats.actions[1].text: token {dc=15} is an authored DC; confirm it isn\'t derived (a save DC from an ability uses {dc:<ability>})', 'Rend: DC 15 is fixed, not worked out from an ability. Leave it if you mean it.'],
    ['stats.ritual: a cantrip is marked ritual; confirm it', 'Ritual: a cantrip is marked as a ritual. Leave it if you mean it.'],
    ['stats.traits[0].text: "DC 15" writes a derived number; use the token {dc:<ability>} instead', 'Trait 1: "DC 15" is typed by hand: insert a save DC with / so it follows the creature'],
    ['stats.components.m: a consumed material component needs a costGp', 'Components material: the spell uses up the material, so give its cost in GP'],
    ['stats.effects[0].name: must match pattern "[^.]$"', 'Effect 1 name: leave off the final period'],
    ['stats.armor.dexMax: a dexMax needs dex', 'Armor Dexterity maximum: turn on adding Dexterity, or clear the maximum'],
    ['name: "Fireball" is an SRD name; a custom entry can\'t reuse one (docs/content-model.md#srd-and-custom-entries)', 'Name: "Fireball" is an SRD name: choose another'],
    ['stats.baseItem: a weapon needs a baseItem: { "oneOf": [] }', 'Base item: choose the equipment this weapon is made from'],
  ])('%s', (message, words) => expect(problemText(message, { stats, derived })).toBe(words));

  /** What the form never shows: a property's name, a token or JSON, a pattern, a file of this repo. */
  const CODE = /\b[a-z]+[A-Z][A-Za-z]*\b|[{}]|pattern|docs\/|config\/|\.json|stats\./;
  const { rules } = read('tests', 'fixtures', 'create', 'rules-round-1.json') as { rules: { id: string; test?: { from: string; set: [string, unknown][] } }[] };

  it('shows none of the code in what breaking a rule says', () => {
    const checks = context();
    let seen = 0;
    for (const rule of rules) {
      if (!rule.test || !forms[rule.test.from.split('/')[0]!]) continue;
      let opened: Opened = { entry: copyOf(rule.test.from), components: partsOf(entryAt(rule.test.from)) };
      for (const [path, to] of rule.test.set) opened = changed(opened, path, (to ?? undefined) as Parameters<typeof changed>[2]);
      for (const issue of draftProblems(opened.entry as Entry, checks, [], opened.components as Entry[], [], { full: true })) {
        expect(problemText(issue.message, { stats: (opened.entry as Entry).stats }), rule.id).not.toMatch(CODE);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(50);
  });
});

describe('the Problems panel', () => {
  const html = renderToString(
    h(Margin, {
      draft: { name: 'Mossfire', summary: '', stats: {} } as never,
      onChange: () => {},
      author: '',
      onAuthorChange: () => {},
      problems: [
        { level: 'error', message: 'name: must NOT have fewer than 1 characters' },
        { level: 'warning', message: 'stats.ritual: a cantrip is marked ritual; confirm it' },
      ],
      onProblemClick: () => {},
    }),
  );

  it('counts errors, and lists warnings apart as notes', () => {
    expect(html).toMatch(/Problems <span class="count count--pill">1<\/span>/);
    expect(html).toMatch(/Notes <span class="count count--plain">1<\/span>/);
    expect(html.indexOf('marked as a ritual')).toBeGreaterThan(html.indexOf('Notes <span'));
  });
});
