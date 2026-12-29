// @vitest-environment happy-dom
// The difficulty calculator (docs/site/templates.md#difficulty-calculator): the party starts at four level 1
// characters, is added to and removed from by keyboard, and is kept in local storage so it carries
// to the next encounter, or lasts for the page with storage blocked. It gives the spec's cases: the
// SRD budget examples, a mixed party, and a spawn table's rows. Without JavaScript the page shows XP and E.
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DifficultyCalculator from '#site/rulesets/dnd-5e-2024/encounter/DifficultyCalculator.tsx';
import { calculatorProps, difficultyLines, hasCalculator, partyCharacters } from '#site/rulesets/dnd-5e-2024/lib/encounter.ts';
import { clampLevel, DEFAULT_PARTY, MAX_PARTY, PARTY_STORAGE_KEY, readParty, resetPageParty, writeParty, type PartyCharacter, type PartyStore } from '#site/rulesets/dnd-5e-2024/lib/party.ts';
import type { DerivedEncounter, EncounterStats } from '#rulesets/dnd-5e-2024/types.ts';

// The encounters' derived values, as tests/rulesets/dnd-5e-2024/encounters.test.ts derives them.
const part = (at: number, min: number, max = min) => ({ at, xp: { min, max } });
const BUGBEAR: DerivedEncounter = { multiplier: 1, xp: { min: 200, max: 200 }, parts: [part(1, 200)], creatureTypes: ['fey'] };
const GROVE: DerivedEncounter = { multiplier: 1, xp: { min: 1125, max: 1125 }, parts: [part(1, 1125)], creatureTypes: ['humanoid', 'monstrosity'] };
const COURT: DerivedEncounter = { multiplier: 1.25, xp: { min: 1875, max: 1875 }, parts: [part(2, 1875)], creatureTypes: ['fey'] };
const AMBUSH: DerivedEncounter = {
  multiplier: 1,
  xp: { min: 75, max: 675 },
  parts: [
    {
      at: 2,
      xp: { min: 75, max: 675 },
      rows: {
        low: { min: 75, average: 112.5, max: 150 },
        moderate: { min: 75, average: 150, max: 225 },
        high: { min: 550, average: 612.5, max: 675 },
      },
    },
  ],
  creatureTypes: ['humanoid'],
};
const NO_ENVIRONMENT: EncounterStats = { parts: [] };
const COURT_STATS: EncounterStats = { parts: [], environment: { multiplier: 1.25, note: 'Waist-deep water' } };
const roster = (title?: string) => ({ part: 'roster' as const, ...(title ? { title } : {}), creatures: [{ ref: 'creature/x', count: 1 }] });
/** A waves encounter: two titled rosters and an untitled one, 100, 450, and 1,000 XP, and 50 base XP. */
const WAVES_STATS: EncounterStats = { baseXp: 50, parts: [roster('First wave'), { part: 'prose', text: 'x' }, roster('Second wave'), roster()] };
const WAVES: DerivedEncounter = { multiplier: 1, xp: { min: 1600, max: 1600 }, parts: [part(0, 100), part(2, 450), part(3, 1000)], creatureTypes: ['fey'] };
const EMPTY: DerivedEncounter = { multiplier: 1, xp: { min: 0, max: 0 }, parts: [], creatureTypes: [] };

/** A store that throws on every read and write, as blocked storage does. */
const blocked: PartyStore = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('SecurityError');
  },
};

let root: HTMLElement;
beforeEach(() => {
  resetPageParty();
  window.localStorage.clear();
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  root.remove();
  vi.restoreAllMocks();
});

const mount = async (derived: DerivedEncounter, stats?: EncounterStats, characters: PartyCharacter[] = []) => {
  await act(() => render(h(DifficultyCalculator, calculatorProps(derived, stats, characters)), root));
};
const text = (selector: string) => root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const budgets = () => [...root.querySelectorAll('.calculator__budgets > div')].map((d) => `${d.querySelector('dt')?.textContent} ${d.querySelector('dd')?.textContent}`).join(', ');
const input = (id: string) => root.querySelector<HTMLInputElement>(`#${id}`)!;
const levels = () => [...root.querySelectorAll<HTMLInputElement>('input[id^="calculator-level-"]')].map((i) => Number(i.value));
const button = (name: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === name)!;
const type = async (field: HTMLInputElement, value: string) => {
  field.value = value;
  await act(() => void field.dispatchEvent(new Event('input', { bubbles: true })));
};
const leave = async (field: HTMLInputElement) => act(() => void field.dispatchEvent(new Event('blur')));
const choose = async (index: number, level: number) => type(input(`calculator-level-${index}`), String(level));
const LIBRARY: PartyCharacter[] = [
  { id: 'aldric-marrowquill', name: 'Aldric Marrowquill', level: 6 },
  { id: 'garrow-stonebrace', name: 'Garrow Stonebrace', level: 3 },
];

describe('the party', () => {
  it('starts at four characters of level 1', () => {
    expect(readParty()).toEqual([1, 1, 1, 1]);
    expect(DEFAULT_PARTY).toEqual([1, 1, 1, 1]);
  });

  it('is kept in local storage', () => {
    writeParty([2, 3, 5]);
    expect(JSON.parse(window.localStorage.getItem(PARTY_STORAGE_KEY)!)).toEqual([2, 3, 5]);
    resetPageParty();
    expect(readParty()).toEqual([2, 3, 5]);
  });

  it('drops a stored value that isn\'t a level, and reads an empty or unreadable party as the default', () => {
    window.localStorage.setItem(PARTY_STORAGE_KEY, JSON.stringify([3, 0, 21, 2.5, '4', 7]));
    expect(readParty()).toEqual([3, 7]);
    window.localStorage.setItem(PARTY_STORAGE_KEY, '[]');
    expect(readParty()).toEqual([1, 1, 1, 1]);
    window.localStorage.setItem(PARTY_STORAGE_KEY, '{');
    expect(readParty()).toEqual([1, 1, 1, 1]);
  });

  it('keeps at least one character and at most ten', () => {
    expect(writeParty([])).toEqual([1, 1, 1, 1]);
    expect(writeParty(Array.from({ length: 14 }, () => 2))).toHaveLength(10);
  });

  it('lasts only for the page when storage is blocked', () => {
    expect(readParty(blocked)).toEqual([1, 1, 1, 1]);
    writeParty([4, 4], blocked);
    expect(readParty(blocked)).toEqual([4, 4]);
  });
});

describe('the calculator', () => {
  it('renders nothing until it mounts, so the page without JavaScript shows only XP and E', () => {
    expect(renderToString(h(DifficultyCalculator, calculatorProps(BUGBEAR)))).toBe('');
  });

  it('features the encounter XP first, large, with E in smaller text and what it reads for the party', async () => {
    await mount(COURT, COURT_STATS);
    const result = root.querySelector('.calculator')!.firstElementChild!;
    expect(result.classList.contains('calculator__result')).toBe(true);
    expect(text('.calculator__xp')).toBe('1,875 XPEnvironment ×1.25 (Waist-deep water)');
    expect(text('.calculator__verdict')).toBe('For your party: Beyond High');
    expect(root.querySelector('.calculator__breakdown')).toBeNull();
  });

  it('gives the SRD examples: a lone bugbear warrior is Low for four level 1 characters', async () => {
    await mount(BUGBEAR);
    expect(levels()).toEqual([1, 1, 1, 1]);
    expect(budgets()).toBe('Low 200 XP, Moderate 300 XP, High 400 XP');
    expect(text('.calculator__xp strong')).toBe('200 XP');
    expect(text('.calculator__verdict')).toBe('For your party: Low');
  });

  it('and two druids and nine stirges are Moderate for five level 3 characters', async () => {
    writeParty([3, 3, 3, 3, 3]);
    await mount(GROVE);
    expect(budgets()).toBe('Low 750 XP, Moderate 1,125 XP, High 2,000 XP');
    expect(text('.calculator__verdict')).toBe('For your party: Moderate');
  });

  it("sums a mixed party's budgets per character", async () => {
    writeParty([2, 3, 5]);
    await mount(COURT);
    expect(budgets()).toBe('Low 750 XP, Moderate 1,125 XP, High 1,700 XP');
    expect(text('.calculator__verdict')).toBe('For your party: Beyond High');
  });

  it("folds a spawn table's rows under the total, each with its average, its span, and what the average reads", async () => {
    await mount(AMBUSH);
    expect(root.querySelector('details.calculator__breakdown')?.hasAttribute('open')).toBe(false);
    const rows = [...root.querySelectorAll('.calculator__breakdown .calculator__step-rows > li')].map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(rows).toEqual([
      'Low row113 XP75–150 XPLow',
      'Moderate row150 XP75–225 XPLow',
      'High row613 XP550–675 XPBeyond High',
    ]);
  });

  it('uses the same whole, grouped XP span before and after hydration', async () => {
    const encounter = { ...AMBUSH, xp: { min: 412.5, max: 1800 } };
    const { fallback } = difficultyLines(NO_ENVIRONMENT, encounter);
    await mount(encounter);
    expect(fallback).toEqual([{ label: 'XP', value: '413–1,800 XP' }]);
    expect(text('.calculator__xp strong')).toBe(fallback[0]!.value);
  });

  it('compares unrounded XP: 112.5 XP is Moderate against a Low budget of 112', async () => {
    const { encounter, labels, environment } = calculatorProps(AMBUSH);
    const budgets = calculatorProps(AMBUSH).budgets.map(() => ({ low: 28, moderate: 1000, high: 2000 }));
    await act(() => render(h(DifficultyCalculator, { budgets, encounter, labels, environment }), root));
    expect(root.querySelector('.calculator__step-rows > li')?.textContent).toContain('Moderate');
  });

  it('sets the party size, keeping the levels and adding members at the last one\'s level', async () => {
    await mount(BUGBEAR);
    await choose(3, 2);
    await type(input('calculator-size'), '6');
    expect(levels()).toEqual([1, 1, 1, 2, 2, 2]);
    await type(input('calculator-size'), '2');
    expect(levels()).toEqual([1, 1]);
    expect(readParty()).toEqual([1, 1]);
  });

  it('holds the party size to 1 and 10: below is 1, above is 10', async () => {
    await mount(BUGBEAR);
    await type(input('calculator-size'), '25');
    expect(levels()).toHaveLength(MAX_PARTY);
    await type(input('calculator-size'), '-3');
    expect(levels()).toHaveLength(1);
    await type(input('calculator-size'), '');
    expect(levels()).toHaveLength(1);
    await leave(input('calculator-size'));
    expect(input('calculator-size').value).toBe('1');
  });

  it('holds each level to 1 through 20: below is 1, above is 20, and the box shows the level once focus leaves', async () => {
    await mount(BUGBEAR);
    await choose(0, 7);
    expect(levels()[0]).toBe(7);
    expect(budgets()).toBe('Low 900 XP, Moderate 1,525 XP, High 2,000 XP');
    await choose(0, 99);
    expect(readParty()[0]).toBe(20);
    expect(input('calculator-level-0').value).toBe('99');
    await leave(input('calculator-level-0'));
    expect(input('calculator-level-0').value).toBe('20');
    await choose(0, -4);
    expect(readParty()[0]).toBe(1);
    expect(readParty()[0]).toBe(1);
    expect([clampLevel(0), clampLevel(21), clampLevel(Number.NaN)]).toEqual([1, 20, 1]);
  });

  it('offers no library button without characters, and a Characters library popover for each member with them', async () => {
    await mount(BUGBEAR);
    expect(root.querySelector('.calculator__library')).toBeNull();
    render(null, root);
    await mount(BUGBEAR, undefined, LIBRARY);
    expect([...root.querySelectorAll('.calculator__library > button')].map((b) => b.textContent)).toEqual(['Character 1▾', 'Character 2▾', 'Character 3▾', 'Character 4▾']);
  });

  it('takes a member from the library: the character\'s level and name, until the level is changed or the character cleared', async () => {
    await mount(BUGBEAR, undefined, LIBRARY);
    await act(() => button('Character 1▾').click());
    expect(root.querySelector('.floating')?.textContent).toContain('Characters library');
    await act(() => button('Aldric MarrowquillLevel 6').click());
    expect(levels()).toEqual([6, 1, 1, 1]);
    expect(root.querySelector('label[for="calculator-level-0"]')?.textContent).toBe('Aldric Marrowquill levelLevel');
    expect(button('Aldric Marrowquill▾')).toBeTruthy();
    expect(root.querySelector('.floating')).toBeNull();
    await choose(0, 5);
    await leave(input('calculator-level-0'));
    expect(root.querySelector('label[for="calculator-level-0"]')?.textContent).toBe('Character 1 levelLevel');
    await act(() => button('Character 1▾').click());
    await act(() => button('Garrow StonebraceLevel 3').click());
    expect(levels()[0]).toBe(3);
    await act(() => button('Garrow Stonebrace▾').click());
    await act(() => [...root.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Clear'))!.click());
    expect(root.querySelector('label[for="calculator-level-0"]')?.textContent).toBe('Character 1 levelLevel');
    expect(levels()[0]).toBe(3);
  });

  it('works by keyboard: native inputs and buttons, each labeled, none with a tabindex', async () => {
    await mount(BUGBEAR, undefined, LIBRARY);
    const controls = [...root.querySelectorAll('input, button')];
    expect(controls.every((c) => !c.hasAttribute('tabindex'))).toBe(true);
    for (const field of root.querySelectorAll('input')) expect(root.querySelector(`label[for="${field.id}"]`)?.textContent).toBeTruthy();
    expect(input('calculator-size').type).toBe('number');
    expect([...root.querySelectorAll('input')].every((field) => field.step === '1' && field.type === 'number')).toBe(true);
  });

  it('announces the result politely as the party changes', async () => {
    await mount(BUGBEAR);
    expect(root.querySelector('[aria-live="polite"]')?.textContent).toContain('200 XP');
  });

  it('carries the party to the next encounter, and follows a change from another tab', async () => {
    await mount(BUGBEAR);
    await choose(1, 4);
    render(null, root);
    resetPageParty();
    await mount(GROVE);
    expect(levels()).toEqual([1, 4, 1, 1]);
    window.localStorage.setItem(PARTY_STORAGE_KEY, '[6]');
    await act(() => void window.dispatchEvent(new StorageEvent('storage', { key: PARTY_STORAGE_KEY })));
    expect(levels()).toEqual([6]);
  });

  it('works for the page with storage blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    await mount(BUGBEAR);
    expect(levels()).toEqual([1, 1, 1, 1]);
    await type(input('calculator-size'), '5');
    expect(levels()).toEqual([1, 1, 1, 1, 1]);
    expect(text('.calculator__xp strong')).toBe('200 XP');
    expect(text('.calculator__verdict')).toBe('For your party: Low');
  });
});

describe('the library characters', () => {
  it('are the ruleset\'s characters by name, each at its total level', () => {
    const loaded = [
      { entry: { ruleset: 'dnd-5e-2024', type: 'character', id: 'b', name: 'Brannock' }, derived: { level: 7 } },
      { entry: { ruleset: 'dnd-5e-2024', type: 'character', id: 'a', name: 'Aldric' }, derived: { level: 6 } },
      { entry: { ruleset: 'dnd-5e-2024', type: 'creature', id: 'c', name: 'Bugbear' }, derived: {} },
      { entry: { ruleset: 'elementals', type: 'character', id: 'd', name: 'Other' }, derived: { level: 2 } },
    ];
    expect(partyCharacters(loaded)).toEqual([
      { id: 'a', name: 'Aldric', level: 6 },
      { id: 'b', name: 'Brannock', level: 7 },
    ]);
  });
});

describe('the Difficulty section without JavaScript', () => {
  it('is on an encounter page only', () => {
    expect(hasCalculator({ ruleset: 'dnd-5e-2024', type: 'encounter' })).toBe(true);
    expect(hasCalculator({ ruleset: 'dnd-5e-2024', type: 'creature' })).toBe(false);
    expect(hasCalculator({ ruleset: 'elementals', type: 'encounter' })).toBe(false);
  });

  it("shows a roster's XP and E, with E's note", () => {
    expect(difficultyLines(COURT_STATS, COURT)).toEqual({
      fallback: [
        { label: 'XP', value: '1,875 XP' },
        { label: 'Environment', value: '×1.25 (Waist-deep water)' },
      ],
      persistent: [],
    });
    expect(difficultyLines(NO_ENVIRONMENT, GROVE)).toEqual({ fallback: [{ label: 'XP', value: '1,125 XP' }], persistent: [] });
  });

  it("shows a spawn table's XP as the span of its rows", () => {
    expect(difficultyLines(NO_ENVIRONMENT, AMBUSH).fallback[0]).toEqual({ label: 'XP', value: '75–675 XP' });
  });

  it('shows the total, and base XP when set', () => {
    expect(difficultyLines(WAVES_STATS, WAVES)).toEqual({
      fallback: [{ label: 'XP', value: '1,600 XP' }],
      persistent: [{ label: 'Base XP', value: '50 XP' }],
    });
  });
});

describe('creature parts in the calculator', () => {
  it('features the total, rated, and folds each part, labeled and rated on its own, under it', async () => {
    await mount(WAVES, WAVES_STATS);
    expect(text('.calculator__xp strong')).toBe('1,600 XP');
    expect(text('.calculator__verdict')).toBe('For your party: Beyond High');
    expect(root.querySelector('.calculator__breakdown')?.hasAttribute('open')).toBe(false);
    expect([...root.querySelectorAll('.calculator__step')].map((li) => li.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      '1First wave100 XPLow',
      '2Second wave450 XPBeyond High',
      '3Creatures 31,000 XPBeyond High',
    ]);
  });

  it('rates a single line for the total when there are no creature parts', async () => {
    await mount(EMPTY, { parts: [] });
    expect(root.querySelector('.calculator__breakdown')).toBeNull();
    expect(text('.calculator__xp strong')).toBe('0 XP');
    expect(text('.calculator__verdict')).toBe('For your party: Low');
  });

  it("rates base XP alone when it's all there is", async () => {
    await mount({ ...EMPTY, xp: { min: 500, max: 500 } }, { baseXp: 500, parts: [] });
    expect(text('.calculator__verdict')).toBe('For your party: Beyond High');
  });
});
