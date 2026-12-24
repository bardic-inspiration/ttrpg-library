// @vitest-environment happy-dom
// What `/` offers in each kind of text field, how a search finds it, and what a phrase's values start at (docs/site/create.md#the-editor-in-the-forms).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { OptionList } from '#site/components/shared/Combobox.tsx';
import { CREATURE_TOKENS } from '#site/lib/create/editor-support.ts';
import { rankItems, snippetsFor, type Skeleton, type TextKind } from '#site/lib/create/skeletons.ts';
import { slotSpecs, type SlotSpec } from '#site/lib/create/slots.ts';

const skeletons = JSON.parse(readFileSync('rulesets/dnd-5e-2024/skeletons.json', 'utf8')) as Skeleton[];
const offered = (type: string, kind: TextKind) => snippetsFor(skeletons, type, kind);
const ids = (type: string, kind: TextKind) => offered(type, kind).map((item) => item.id);
const phrases = (type: string, kind: TextKind) => offered(type, kind).filter((item) => item.hint === 'Phrase').map((item) => item.id);
const found = (type: string, kind: TextKind, query: string) => rankItems(offered(type, kind).filter((item) => !item.note), query).map((item) => item.id);

describe('what a field’s kind offers', () => {
  it('gives flavour text no phrase and no value', () => {
    for (const type of ['subclass', 'class', 'creature']) expect(ids(type, 'lore')).toEqual([]);
  });

  it('gives requirements and bookkeeping the values, and no phrase', () => {
    expect(phrases('class', 'note')).toEqual([]);
    expect(ids('class', 'note')).toContain('value-ability');
  });

  it('puts a higher-level box’s own phrase first, and keeps each box’s phrase to itself', () => {
    expect(ids('spell', 'higher-level')[0]).toBe('higher-level-slot');
    expect(ids('spell', 'cantrip-upgrade')[0]).toBe('cantrip-upgrade');
    expect(offered('spell', 'higher-level')[0]!.first).toBe(true);
    expect(phrases('spell', 'higher-level')).toEqual(['higher-level-slot']);
    expect(phrases('spell', 'cantrip-upgrade')).toEqual(['cantrip-upgrade']);
    for (const id of ['higher-level-slot', 'cantrip-upgrade']) expect(ids('spell', 'rules')).not.toContain(id);
  });

  it('offers no phrase for what has fields of its own', () => {
    for (const type of ['creature', 'item']) for (const id of ['attack-with-rider', 'recharge-breath', 'charges-and-recharge']) expect(ids(type, 'rules')).not.toContain(id);
  });
});

describe('a search of `/`', () => {
  it.each([
    ['save', 'saving-throw-effect'],
    ['half', 'saving-throw-effect'],
    ['fire', 'value-damage'],
    ['dex', 'value-ability'],
    ['heal', 'healing'],
    ['hurt', 'value-damage'],
  ])('finds something for “%s”', (query, id) => {
    expect(found('spell', 'rules', query)).toContain(id);
  });

  it('finds a creature’s damage token by what it’s for', () => {
    for (const query of ['fire', 'hurt']) expect(rankItems(CREATURE_TOKENS, query).map((item) => item.id)).toContain('dmg');
    expect(rankItems(CREATURE_TOKENS, 'dex').map((item) => item.id)).toContain('mod');
  });

  it('ranks a label’s start, then a word’s start, then the hint, then keywords', () => {
    const items = [
      { id: 'keyword', label: 'Zed', keywords: ['sav'] },
      { id: 'hint', label: 'Ability', hint: 'Save or check' },
      { id: 'word', label: 'Half save' },
      { id: 'start', label: 'Saving throw effect' },
    ];
    expect(rankItems(items, 'sav').map((item) => item.id)).toEqual(['start', 'word', 'hint', 'keyword']);
    expect(found('spell', 'rules', 'sav')[0]).toBe('saving-throw-effect');
  });

  it('says where a creature’s attacks and breaths are written, as a line rather than an item', () => {
    for (const query of ['attack', 'breath']) {
      const notes = rankItems(offered('creature', 'rules').filter((item) => item.note), query);
      expect(notes.map((item) => item.label)).toEqual(['Attacks are added under Actions.']);
    }
    expect(offered('spell', 'rules').some((item) => item.note)).toBe(false);
  });
});

describe('a spell’s starting values', () => {
  const start = (spec: SlotSpec) => (spec as Extract<SlotSpec, { control: 'form' }>).start;
  const specs = (level: number, effect?: string) => slotSpecs({ type: 'spell', rules: [], level, ...(effect !== undefined && { effect }) });

  it('start “above” at the spell’s level, and the die at the one its effect deals', () => {
    const fireball = specs(3, 'Each creature takes 8d6 Fire damage.');
    expect(start(fireball['spell-level']).n).toBe(3);
    expect(start(fireball.dice).dice).toBe('1d6');
    expect(start(specs(0, 'The target takes 1d10 Force damage.')['cantrip-scaling']).die).toBe('1d10');
  });

  it('keep the usual die until the effect deals one', () => {
    expect(start(specs(0)['cantrip-scaling']).die).toBe('1d8');
    expect(start(specs(1, 'Nothing rolled.').dice).dice).toBe('1d8');
  });
});

describe('a list’s lit row', () => {
  const host = document.createElement('div');
  document.body.append(host);
  afterEach(() => act(() => render(null, host)));

  it('follows the pointer', async () => {
    const moved: number[] = [];
    const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
    await act(() => render(h(OptionList, { id: 'l', label: 'L', options, active: 0, onActive: (i) => moved.push(i), onPick: () => undefined }), host));
    await act(() => void host.querySelectorAll('[role=option]')[1]!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })));
    expect(moved).toEqual([1]);
  });
});
