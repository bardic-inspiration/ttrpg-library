import { describe, expect, it } from 'vitest';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import { groupRefs, splitHomebrew, zoneRefs, type RefTarget } from '#site/lib/entries/ref-groups.ts';

const targets = new Map<string, RefTarget>([
  ['spell/frost-lance', { type: 'spell', name: 'Frost Lance', path: 'dnd-5e-2024/spell/frost-lance/', official: false }],
  ['item/wand-of-frost-lances', { type: 'item', name: 'Wand of Frost Lances', path: 'dnd-5e-2024/item/wand-of-frost-lances/', official: false }],
  ['creature/cinder-witch', { type: 'creature', name: 'Cinder Witch', path: 'dnd-5e-2024/creature/cinder-witch/', official: true }],
]);
const labels = ruleset.refLabels.bind(ruleset);

describe('dnd-5e-2024 ref labels (docs/content-model.md#references)', () => {
  it('labels spell lists "Casts" and gear "Gear"', () => {
    expect(labels('item', 'stats.spells[0].spell')).toEqual({ forward: 'Casts', back: 'Cast by' });
    expect(labels('creature', 'stats.spellcasting.perDay.1[0]')).toEqual({ forward: 'Casts', back: 'Cast by' });
    expect(labels('creature', 'stats.gear[2]')).toEqual({ forward: 'Gear', back: 'Carried by' });
    expect(labels('spell', 'requires[0]')).toEqual({ forward: 'Requires', back: 'Required by' });
    expect(labels('variant-rule', 'stats.affects[0]')).toEqual({ forward: 'Affects', back: 'Affected by' });
    expect(labels('variant-rule', 'stats.sections[0].entries[1]')).toEqual({ forward: 'Includes', back: 'Appears in' });
    expect(labels('spell', 'stats.somethingElse')).toEqual({ forward: 'References', back: 'Referenced by', generic: true });
  });
});

describe('groupRefs (docs/site/detail.md#detail-page)', () => {
  it('prefers a specific relationship within a zone and keeps references to other zones', () => {
    const key = 'encounter/guard';
    const guard = { type: 'encounter', name: 'Guard', official: false, path: 'encounter/guard/' };
    const refs = zoneRefs(['bridge', 'gate'], [
      { key, zone: 'bridge', path: 'stats.parts[0].map' },
      { key, zone: 'bridge', path: 'stats.setIn' },
      { key, zone: 'gate', path: 'stats.parts[1].map' },
    ], new Map([[key, guard]]), labels);
    expect(refs[0]!.groups).toEqual([{ label: labels('encounter', 'stats.setIn').back, targets: [guard] }]);
    expect(refs[1]!.groups).toEqual([{ label: labels('encounter', 'stats.parts[1].map').back, targets: [guard] }]);
    expect(groupRefs('map', [], [{ key, path: 'stats.parts[0].map' }, { key, path: 'requires[0]' }], new Map([[key, guard]]), labels).back)
      .toEqual([{ label: labels('encounter', 'requires[0]').back, targets: [guard] }]);
  });

  it('shows the wand casting Frost Lance, and Frost Lance cast by the wand and a creature', () => {
    expect(groupRefs('item', [{ path: 'stats.spells[0].spell', key: 'spell/frost-lance' }], [], targets, labels)).toEqual({
      forward: [{ label: 'Casts', targets: [targets.get('spell/frost-lance')] }],
      back: [],
    });
    const back = groupRefs(
      'spell',
      [],
      [
        { path: 'stats.spellcasting.atWill[0]', key: 'creature/cinder-witch' },
        { path: 'stats.spellcasting.perDay.1[0]', key: 'creature/cinder-witch' },
        { path: 'stats.spells[0].spell', key: 'item/wand-of-frost-lances' },
      ],
      targets,
      labels,
    );
    expect(back.back).toEqual([
      { label: 'Cast by', targets: [targets.get('creature/cinder-witch'), targets.get('item/wand-of-frost-lances')] },
    ]);
  });

  // #425: Acid Arrow's dragons cast it and name it in their text, so they showed twice.
  it('lists a target under a specific label only, not again under the generic one', () => {
    const { forward, back } = groupRefs(
      'creature',
      [
        { path: 'stats.spellcasting.atWill[0]', key: 'spell/frost-lance' },
        { path: 'stats.actions[0].text', key: 'spell/frost-lance' },
        { path: 'stats.actions[1].text', key: 'item/wand-of-frost-lances' },
      ],
      [
        { path: 'stats.actions[0].text', key: 'creature/cinder-witch' },
        { path: 'stats.spellcasting.atWill[0]', key: 'creature/cinder-witch' },
        { path: 'stats.traits[0].text', key: 'item/wand-of-frost-lances' },
      ],
      targets,
      labels,
    );
    expect(forward).toEqual([
      { label: 'Casts', targets: [targets.get('spell/frost-lance')] },
      { label: 'References', targets: [targets.get('item/wand-of-frost-lances')] },
    ]);
    // Groups keep their first-seen order; the generic one keeps only the wand.
    expect(back).toEqual([
      { label: 'Referenced by', targets: [targets.get('item/wand-of-frost-lances')] },
      { label: 'Cast by', targets: [targets.get('creature/cinder-witch')] },
    ]);
  });

  it('skips a link whose target is unknown', () => {
    expect(groupRefs('item', [{ path: 'stats.spells[0].spell', key: 'spell/gone' }], [], targets, labels).forward).toEqual([]);
  });
});

describe('splitHomebrew (docs/site/detail.md#detail-page)', () => {
  it('keeps each group\'s official targets, moves its homebrew ones to a group of the same label, and drops an empty group', () => {
    const [lance, wand, witch] = ['spell/frost-lance', 'item/wand-of-frost-lances', 'creature/cinder-witch'].map((k) => targets.get(k)!);
    expect(splitHomebrew([
      { label: 'Cast by', targets: [witch!, wand!] },
      { label: 'Spells', targets: [lance!] },
    ])).toEqual({
      official: [{ label: 'Cast by', targets: [witch] }],
      homebrew: [{ label: 'Cast by', targets: [wand] }, { label: 'Spells', targets: [lance] }],
    });
  });
});
