// @vitest-environment happy-dom
// A create sheet offers the ruleset's lists and prints the detail page's words (docs/site/create.md#page-forms): no
// list is typed again in the forms, and over the whole library a line the page also words reads the same.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import type { BackgroundStats, ItemStats, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { refTargetNames } from '#site/lib/create/editor-support.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { modifierLine } from '#site/rulesets/dnd-5e-2024/forms/item-sheet.tsx';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { spellLine } from '#site/rulesets/dnd-5e-2024/lib/item.ts';
import { startingEquipment } from '#site/rulesets/dnd-5e-2024/lib/starting-equipment.ts';
import { createSources, handLists, vocabularies } from '../../../scripts/evaluate-create/duplicates.ts';

const ROOT = process.cwd();
const RULESET = 'dnd-5e-2024';

/** The lists kept by hand, each because its words or its order are the form's own. */
const KEPT: Record<string, string> = {
  ARMOR_GROUPS: 'the phrase book has no words for training groups',
  WHILE_WORDS: 'the phrase book has no words for these conditions',
  WEAPON_WORDS: 'the phrase book has no words for these weapons',
  SPEED_MODES: 'the order is the form’s',
  ARMOR_WORDS: 'the lower-case words of a training line',
  KIND_LABELS: 'an action’s and a modifier’s kinds, in the form’s words',
  LIST_KINDS: 'the order an action list offers its kinds',
  OTHER_KINDS: 'the order an action list offers its kinds',
  HEIGHTS: 'a starting height for each size',
};

describe('lists', () => {
  it('are typed once: no form lists a ruleset vocabulary’s values again', () => {
    // A list of property names says which fields to copy, not what to offer.
    const known = vocabularies(ROOT).filter((v) => !v.name.endsWith(' properties'));
    const files = createSources(ROOT).filter((f) => /\/(forms|create\/page)\/[^/]+\.tsx?$/.test(f));
    const typed = files.flatMap((file) => handLists(file, readFileSync(join(ROOT, file), 'utf8'), known)).filter((list) => !(list.name in KEPT));
    expect(typed.map((list) => `${list.at} ${list.name} repeats ${list.repeats}`)).toEqual([]);
  });
});

const entries = (type: string): Entry[] => {
  const dir = join(ROOT, 'content', RULESET, type);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Entry);
};

describe('lines', () => {
  const library = Object.fromEntries(['background', 'class', 'equipment', 'feat', 'item', 'spell'].map((type) => [type, entries(type)]));
  const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
  const records = [...Object.values(library).flat().map(({ type, id, name }) => ({ type, id, name })), ...rules.map((r) => ({ type: r.key.split('/')[0]!, id: r.key.split('/')[1]!, name: r.name }))];
  const names = refTargetNames(records, rules);
  const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
  const plain = (markdown: string): string => {
    const box = document.createElement('div');
    box.innerHTML = renderInlineMarkdown(markdown, { names, ruleset: RULESET });
    return squash(box.textContent ?? '');
  };
  /** The printed text of a sheet's lines, by their cards' paths. */
  const linesOf = (entry: Entry, paths: readonly string[]): string[] => {
    const form = forms[entry.type]!;
    const root = document.createElement('div');
    render(h(form.Sheet, { draft: form.toDraft(entry), onChange: () => {}, focus: () => {}, open: undefined, library: records }), root);
    const found = paths.map((path) => squash(root.querySelector(`[data-card-path="${path}"] .page-line__content`)?.textContent ?? ''));
    render(null, root);
    return found;
  };

  it('word a background’s and a class’s starting equipment as the page does', () => {
    const wrong = [...library.background!, ...library.class!].flatMap((entry) => {
      const options = ((entry.stats as Partial<BackgroundStats>).equipment ?? []) as StartingOption[];
      // The page's sentence, cut into its options.
      const page = plain(startingEquipment(options, names)).replace(/^Choose [^:]*: /, '').split(/; (?:or )?(?=\([A-Z]\) )/);
      return linesOf(entry, options.map((_, i) => `equipment.${i}`)).flatMap((sheet, i) => (sheet === page[i] ? [] : [`${entry.id}: ${sheet} / ${page[i]}`]));
    });
    expect(wrong).toEqual([]);
  });

  it('word the spells an item casts as the page does', () => {
    const wrong = library.item!.flatMap((entry) => {
      const spells = (entry.stats as ItemStats).spells ?? [];
      if (spells.length === 0) return [];
      const page = spells.map((spell) => {
        const { markdown, notes } = spellLine(spell, names);
        return `${plain(markdown)}${notes ? `, ${notes}` : ''}`;
      });
      const [sheet] = linesOf(entry, ['spells']);
      return sheet === page.join('; ') ? [] : [`${entry.id}: ${sheet} / ${page.join('; ')}`];
    });
    expect(wrong).toEqual([]);
  });

  it('print a negative modifier with a minus sign, as the page does', () => {
    expect(modifierLine({ kind: 'attack-bonus', value: -1 })).toBe('Attack roll bonus, \u22121');
  });
});
