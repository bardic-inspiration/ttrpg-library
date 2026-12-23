// @vitest-environment happy-dom
// Lens D's check of the words written twice (issue #925): where a create sheet words a line the detail page's own composer also words,
// both are run over every library entry and compared, so a copy that has drifted shows as a number.
// `EVAL_OUT=out.json npx vitest run --config tests/evaluate-create/vitest.config.ts duplicates` writes the counts and the first examples
// (default `snapshots/evaluate/words.json`). It runs under vitest because the sheets import CSS.
import { it } from 'vitest';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { h, render } from 'preact';
import { signed as derivedSigned } from '#rulesets/dnd-5e-2024/derive.ts';
import type { BackgroundStats, ClassStats, EquipmentStats, ItemStats, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { formatStartingOption } from '#site/components/create/page/StartingEquipmentCard.tsx';
import { refTargetNames } from '#site/lib/create/editor-support.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { itemSpellLine, modifierLine } from '#site/rulesets/dnd-5e-2024/forms/item-sheet.tsx';
import { backgroundLines } from '#site/rulesets/dnd-5e-2024/lib/background.ts';
import { propertiesText } from '#site/rulesets/dnd-5e-2024/lib/equipment.ts';
import { spellLine } from '#site/rulesets/dnd-5e-2024/lib/item.ts';
import { startingEquipment } from '#site/rulesets/dnd-5e-2024/lib/starting-equipment.ts';

const RULESET = 'dnd-5e-2024';
const ROOT = process.cwd();
const TYPES = ['background', 'class', 'equipment', 'feat', 'item', 'spell'];
const entries = (type: string): Entry[] => {
  const dir = join(ROOT, 'content', RULESET, type);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Entry);
};

it('compares the words the sheets and the pages each write', () => {
  const library = Object.fromEntries(TYPES.map((type) => [type, entries(type)]));
  const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
  const records = [...Object.values(library).flat().map(({ type, id, name }) => ({ type, id, name })), ...rules.map((r) => ({ type: r.key.split('/')[0]!, id: r.key.split('/')[1]!, name: r.name }))];
  const names = refTargetNames(records, rules);
  const plain = (markdown: string): string => {
    const box = document.createElement('div');
    box.innerHTML = renderInlineMarkdown(markdown, { names, ruleset: RULESET });
    return (box.textContent ?? '').replace(/\s+/g, ' ').trim();
  };
  /** The printed text of a sheet's line, by its card's path. */
  const lineOf = (entry: Entry, path: string): string => {
    const form = forms[entry.type]!;
    const root = document.createElement('div');
    render(h(form.Sheet, { draft: form.toDraft(entry), onChange: () => {}, focus: () => {}, open: undefined, library: records }), root);
    const text = root.querySelector(`[data-card-path="${path}"] .page-line__content`)?.textContent ?? '';
    render(null, root);
    return text.replace(/\s+/g, ' ').trim();
  };
  const out: Record<string, { lines: number; differ: number; examples: { entry: string; sheet: string; page: string }[] }> = {};
  const compare = (what: string, entry: Entry, sheet: string, page: string) => {
    const at = (out[what] ??= { lines: 0, differ: 0, examples: [] });
    at.lines += 1;
    if (sheet === page) return;
    at.differ += 1;
    if (at.examples.length < 3) at.examples.push({ entry: `${entry.type}/${entry.id}`, sheet, page });
  };

  for (const entry of [...library.background!, ...library.class!]) {
    const options = ((entry.stats as Partial<BackgroundStats & ClassStats>).equipment ?? []) as StartingOption[];
    // The page's sentence, cut into its options.
    const page = plain(startingEquipment(options, names)).replace(/^Choose [^:]*: /, '').split(/; (?:or )?(?=\([A-Z]\) )/);
    options.forEach((option, i) => compare('a starting equipment option', entry, formatStartingOption(option, i, names), page[i] ?? ''));
  }
  for (const entry of library.background!) {
    const lines = new Map(backgroundLines(entry.stats as BackgroundStats, names).map((line) => [line.label, plain(line.value)]));
    compare("a background's feat", entry, lineOf(entry, 'feat'), lines.get('Feat')!);
    compare("a background's skills", entry, lineOf(entry, 'skills'), lines.get('Skill Proficiencies')!);
    compare("a background's tool", entry, lineOf(entry, 'tool'), lines.get('Tool Proficiency')!);
  }
  for (const entry of library.equipment!) {
    const { weapon } = entry.stats as EquipmentStats;
    if (weapon) compare("a weapon's properties", entry, lineOf(entry, 'weapon.properties'), plain(propertiesText(weapon)));
  }
  for (const entry of library.item!) {
    for (const spell of (entry.stats as ItemStats).spells ?? []) {
      const { markdown, notes } = spellLine(spell, names);
      compare("an item's spell", entry, itemSpellLine(spell, records), `${plain(markdown)}${notes ? `, ${notes}` : ''}`);
    }
  }
  const minus = {
    'a creature, or an item on its page': derivedSigned(-1),
    "an item's modifier on its sheet": modifierLine({ kind: 'attack-bonus', value: -1 } as Parameters<typeof modifierLine>[0]).split(', ')[1],
  };
  const file = process.env.EVAL_OUT ?? 'snapshots/evaluate/words.json';
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ ...out, minus }, null, 2)}\n`);
});
