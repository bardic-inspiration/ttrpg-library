import { createContainer } from '#tests/support/container.ts';
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import type { Entry } from '#site/lib/data/library.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import { fixtureLibrary, textOf } from '#tests/support/library-fixtures.ts';

const lib = await fixtureLibrary();

async function render(entry: Entry, derived: Record<string, unknown>, extra: Record<string, unknown> = {}): Promise<string> {
  const container = await createContainer();
  return container.renderToString(EntryTemplate, { props: { entry, derived, names: lib.names, ...extra } });
}

describe('type templates render the example entries (docs/site/templates.md#templates)', () => {
  it('renders the cinder hound with its derived numbers', async () => {
    const { entry, derived } = lib.byId('cinder-hound');
    const text = textOf(await render(entry, derived));
    for (const line of [
      'Cinder Hound',
      'Medium Monstrosity, Unaligned',
      'AC 13 (natural armor)',
      'Initiative +2 (12)',
      'HP 32 (5d8 + 10)',
      'Skills Perception +3, Stealth +4',
      'Senses Darkvision 60 ft.; Passive Perception 13',
      'CR 2 (XP 450; PB +2)',
      'Smoldering Hide. A creature that touches the hound or hits it with a melee attack while within 5 feet of it takes 2 (1d4) Fire damage.',
      'Bite. Melee Attack Roll: +4, reach 5 ft. Hit: 6 (1d8 + 2) Piercing damage plus 3 (1d6) Fire damage.',
      'Ember Breath (Recharge 5–6). Dexterity Saving Throw: DC 12, each creature in a 15-foot Cone. Failure: 10 (3d6) Fire damage. Success: Half damage.',
    ]) {
      expect(text).toContain(line);
    }
  });

  it('renders a creature with only a Reaction with no Actions section (docs/rulesets/dnd-5e-2024.md#creatures)', async () => {
    const { entry } = lib.byId('cinder-hound');
    const { actions: _actions, traits: _traits, ...rest } = entry.stats as Record<string, unknown>;
    const stats = { ...rest, reactions: [{ name: 'Shriek', kind: 'other', text: 'The hound shrieks.' }] };
    const { deriveCreature } = await import('#rulesets/dnd-5e-2024/derive.ts');
    const { tables } = await import('#rulesets/dnd-5e-2024/index.ts');
    const derived = deriveCreature(stats as never, tables) as unknown as Record<string, unknown>;
    const html = await render({ ...entry, stats }, derived);
    expect(html).not.toMatch(/>Actions</);
    expect(textOf(html)).toContain('Reactions Shriek. The hound shrieks.');
  });

  it('renders Frost Lance as a spell card with Higher-Level Callout', async () => {
    const { entry, derived } = lib.byId('frost-lance');
    const html = await render(entry, derived);
    const text = textOf(html);
    expect(html).toContain('data-type="spell"');
    expect(html).toContain('<div class="callout"><p class="callout__title">Using a Higher-Level Spell Slot</p>');
    expect(html).not.toMatch(/<h[1-6]\b[^>]*>Using a Higher-Level Spell Slot/);
    for (const line of [
      'Level 1 Evocation (Sorcerer, Wizard)',
      'Casting Time Action',
      'Range 60 feet',
      'Components V, S, M (a sliver of ice)',
      'Duration Instantaneous',
      'the target takes 3d8 Cold damage',
      'Using a Higher-Level Spell Slot The damage increases by 1d8 for each spell slot level above 1.',
    ]) {
      expect(text).toContain(line);
    }
  });

  it('renders Cantrip Upgrade inside a Callout without headings', async () => {
    const { entry, derived } = lib.byId('frost-lance');
    const stats = {
      ...(entry.stats as Record<string, unknown>),
      level: 0,
      higherLevels: undefined,
      cantripUpgrade: 'The damage increases by 1d8 when you reach levels 5 (2d8), 11 (3d8), and 17 (4d8).',
    };
    const html = await render({ ...entry, stats }, derived);
    expect(html).toContain('<div class="callout"><p class="callout__title">Cantrip Upgrade</p>');
    expect(html).not.toMatch(/<h[1-6]\b[^>]*>Cantrip Upgrade/);
    expect(textOf(html)).toContain(
      'Cantrip Upgrade The damage increases by 1d8 when you reach levels 5 (2d8), 11 (3d8), and 17 (4d8).',
    );
  });

  it('renders a reaction trigger as markdown (docs/rulesets/dnd-5e-2024.md#spells)', async () => {
    const { entry, derived } = lib.byId('frost-lance');
    const stats = { ...(entry.stats as Record<string, unknown>), castingTime: { amount: 1, unit: 'reaction', trigger: 'when targeted by the *Magic Missile* spell' } };
    const html = await render({ ...entry, stats }, derived);
    expect(html).toContain('which you take when targeted by the <em>Magic Missile</em> spell');
    expect(textOf(html)).toContain('Casting Time Reaction, which you take when targeted by the Magic Missile spell');
  });

  it('renders AbilityTable with proficient save class on screen and table in print/capture', async () => {
    const AbilityTable = (await import('#site/components/templates/parts/AbilityTable.tsx')).default;
    const rows = [
      { ability: 'STR', score: 16, mod: '+3', save: '+3' },
      { ability: 'DEX', score: 14, mod: '+2', save: '+5' },
      { ability: 'CON', score: 12, mod: '+1', save: '+4', proficient: false },
      { ability: 'INT', score: 10, mod: '+0', save: '+0', proficient: true },
    ];
    const container = await createContainer();
    const screen = renderToString(h(AbilityTable, { rows, mode: 'screen' }));
    expect(screen).toContain('class="ability-strip"');
    const boxes = [...screen.matchAll(/<div class="ability-strip__box"[^>]*>([\s\S]*?)<\/div>/g)].map((m) => m[1]!);
    expect(boxes[0]).not.toContain('ability-strip__save--proficient');
    expect(boxes[1]).toContain('ability-strip__save--proficient');
    expect(boxes[2]).not.toContain('ability-strip__save--proficient');
    expect(boxes[3]).toContain('ability-strip__save--proficient');

    const print = renderToString(h(AbilityTable, { rows, mode: 'print' }));
    expect(print).toContain('class="ability-table"');
    expect(print).not.toContain('ability-strip');
  });

  it('renders the Wand of Frost Lances as a magic item card, with the spell by name and markdown as markup', async () => {
    const { entry, derived } = lib.byId('wand-of-frost-lances');
    const html = await render(entry, derived);
    const text = textOf(html);
    expect(html).toContain('data-rarity="uncommon"');
    expect(html).toContain('<em>Frost Lance</em>');
    for (const line of [
      'Wand, Uncommon (Requires Attunement by a spellcaster)',
      'Charges 7; regains 1d6 + 1 daily at dawn',
      'If you expend the last charge, roll 1d20. On a 1, the wand melts away.',
      'Frost Lance (1 charge; +5 to hit)',
    ]) {
      expect(text).toContain(line);
    }
  });

  it('renders markdown in every creature text field, after tokens, and plain fields as plain text (docs/content-model.md#text-fields)', async () => {
    const { entry, derived } = lib.byId('cinder-hound');
    const e = structuredClone(entry) as Entry & { stats: Record<string, any> };
    const d = structuredClone(derived) as Record<string, any>;
    const s = e.stats;
    s.traits[0].text = 'It glows *dimly*, dealing {dmg:1d4} Fire damage.\n\n- one\n- two';
    s.actions[0].name = 'Bite *Hot*';
    s.actions[0].onHit = '*Constitution Saving Throw:* DC 10. **Charred**';
    s.actions[1].onSuccess = 'Half damage. *Ouch.*';
    s.legendaryActions = { uses: 3, intro: 'It acts **{atk:dex}** times.', items: [{ name: 'Snap', kind: 'other', text: 'It *snaps*.' }] };
    d.legendaryActions = { items: [{}] };
    s.spellcasting = { ability: 'wis', atWill: ['Light *Bright*'], note: 'It casts *nothing* else.' };
    d.spellcasting = { dc: 11, attackBonus: 3 };
    const html = await render(e, d);
    expect(html).toContain('<em>dimly</em>, dealing 2 (1d4) Fire damage.');
    expect(html).toMatch(/<ul>\s*<li>one<\/li>\s*<li>two<\/li>\s*<\/ul>/);
    expect(html).toContain('<em>Constitution Saving Throw:</em> DC 10. <strong>Charred</strong>');
    expect(html).toContain('Half damage. <em>Ouch.</em>');
    expect(html).toContain('<strong>+4</strong> times.');
    expect(html).toContain('<em><strong>Snap.</strong></em> It <em>snaps</em>.');
    expect(html).toContain('It casts <em>nothing</em> else.');
    // Names and spell strings are plain text, not markdown.
    expect(html).toContain('<em><strong>Bite *Hot*.</strong></em>');
    expect(html).toContain('Light *Bright*');
    expect(html).not.toMatch(/\*(dimly|Charred|snaps|nothing)\*/);
  });

  it('opens Legendary Actions with the italic uses line, then the intro, in one paragraph (#142)', async () => {
    const { entry, derived } = lib.byId('cinder-hound');
    const e = structuredClone(entry) as Entry & { stats: Record<string, any> };
    const d = structuredClone(derived) as Record<string, any>;
    e.stats.legendaryActions = { uses: 3, usesInLair: 4, intro: 'Immediately after another creature\'s turn, it acts.', items: [{ name: 'Snap', kind: 'other', text: 'It snaps.' }] };
    d.legendaryActions = { items: [{}] };
    const html = await render(e, d);
    expect(html).toContain('<p><em>Legendary Action Uses: 3 (4 in Lair).</em> Immediately after another creature&#39;s turn, it acts.</p>');
    delete e.stats.legendaryActions.intro;
    expect(await render(e, d)).toContain('<p><em>Legendary Action Uses: 3 (4 in Lair).</em></p>');
  });

  it('nests headings under the level it is given', async () => {
    const { entry, derived } = lib.byId('cinder-hound');
    const html = await render(entry, derived, { level: 3 });
    expect(html).toMatch(/<h3[^>]*>Cinder Hound<\/h3>/);
    expect(html).toMatch(/<h4[^>]*>Actions<\/h4>/);
  });

  it('marks the render mode, defaulting to screen', async () => {
    const { entry, derived } = lib.byId('frost-lance');
    expect(await render(entry, derived)).toContain('data-mode="screen"');
    expect(await render(entry, derived, { mode: 'capture' })).toContain('data-mode="capture"');
  });
});

describe('templates compute no rules values (docs/rulesets.md#inputs-and-derived-values, docs/site/templates.md#templates)', () => {
  it('shows whatever the derived values say, so every number comes from the ruleset module', async () => {
    const { entry, derived } = lib.byId('cinder-hound');
    const d = structuredClone(derived) as Record<string, any>;
    d.hp = { ...d.hp, average: 999, formula: '5d8 + 994' };
    d.initiative = { bonus: 7, score: 17 };
    d.passivePerception = 21;
    d.actions[0].attackBonus = 11;
    d.actions[1].saveDc = 19;
    const text = textOf(await render(entry, d));
    expect(text).toContain('HP 999 (5d8 + 994)');
    expect(text).toContain('Initiative +7 (17)');
    expect(text).toContain('Passive Perception 21');
    expect(text).toContain('Melee Attack Roll: +11');
    expect(text).toContain('DC 19');
  });
});

describe('generic template (docs/site/templates.md#templates)', () => {
  it('falls back for a template name with no component', () => {
    expect(templateFor('spell-card')).toBe('spell-card');
    expect(templateFor('npc-sheet')).toBe('generic');
    expect(templateFor(undefined)).toBe('generic');
  });

  it('renders fixed keys and stats as a definition list, by presence alone', async () => {
    const entry: Entry = {
      ruleset: 'dnd-5e-2024',
      author: 'bardic-inspiration',
      type: 'location',
      id: 'ember-gate',
      name: 'Ember Gate',
      summary: 'A gate of cooling slag at the edge of the forge district.',
      description: 'Smoke *always* curls from its hinges.',
      stats: { level: 0, open: false, guardedBy: { ref: 'creature/cinder-hound' }, size: { width: 20, height: 30 } },
      meta: { createdAt: '2026-11-02', source: { kind: 'manual' } },
    };
    const html = await render(entry, {});
    const text = textOf(html);
    expect(html).toContain('<em>always</em>');
    for (const line of ['Ember Gate', 'A gate of cooling slag', 'Level 0', 'Open No', 'Guarded by Cinder Hound', 'Size width 20', 'Size height 30']) {
      expect(text).toContain(line);
    }
    expect(text).not.toContain('Cursed');
  });

  it('renders text tokens in stats through the entry\'s ruleset module, not in derived values', async () => {
    const entry: Entry = {
      ruleset: 'dnd-5e-2024',
      author: 'bardic-inspiration',
      type: 'location',
      id: 'ember-gate',
      name: 'Ember Gate',
      summary: 'A gate of cooling slag.',
      stats: { text: 'Opens on {roll}.', size: 'large' },
      meta: { createdAt: '2026-11-02', source: { kind: 'manual' } },
    };
    const module = {
      renderTokens: (type: string, text: string, derived: Record<string, unknown>) =>
        text.replace('{roll}', `${type} ${String(derived.roll)}`),
    };
    const text = textOf(await render(entry, { roll: 6 }, { module }));
    expect(text).toContain('Text Opens on location 6.');
    expect(text).toContain('Roll 6');
  });

  it('shows derived values after stats, labeled the same way, in the order the ruleset derives them', async () => {
    const entry: Entry = {
      ruleset: 'dnd-5e-2024',
      author: 'bardic-inspiration',
      type: 'location',
      id: 'ember-gate',
      name: 'Ember Gate',
      summary: 'A gate of cooling slag.',
      stats: { size: 'large' },
      meta: { createdAt: '2026-11-02', source: { kind: 'manual' } },
    };
    const text = textOf(await render(entry, { crew: 4, systemPoints: 0, dockable: false, beatenBy: ['red', 'blue'] }));
    for (const line of ['Size large', 'Crew 4', 'System points 0', 'Dockable No', 'Beaten by red, blue']) expect(text).toContain(line);
    expect(text.indexOf('Size large')).toBeLessThan(text.indexOf('Crew 4'));
    expect(text.indexOf('Crew 4')).toBeLessThan(text.indexOf('Beaten by'));
  });
});

describe('the registry names a template that resolves (docs/site/templates.md#templates)', () => {
  it('maps every `template` in config/types.json to a page template or a config', async () => {
    const registry = (await import('#config/types.json')).default as Record<string, { types: Record<string, { template?: string }> }>;
    const { PAGE_TEMPLATES } = await import('#site/lib/entries/template.ts');
    const { STAT_BLOCK_CONFIGS } = await import('#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts');
    const names = Object.values(registry).flatMap(({ types }) => Object.values(types).flatMap(({ template }) => (template === undefined ? [] : [template])));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect([...PAGE_TEMPLATES, ...Object.keys(STAT_BLOCK_CONFIGS)], name).toContain(name);
    }
  });
});
