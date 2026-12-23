// Lens D's measuring aids (scripts/evaluate-create/duplicates.ts, leftovers.ts, verdicts.ts): the copies, lists, and leftovers they find
// in a source, and which measured pairs a verdict covers. Whether the forms still hold them is the round's to check, not a test's.
import { describe, expect, it } from 'vitest';
import { exactCopies, handLists, nearCopies, sameNames, unitsIn } from '#scripts/evaluate-create/duplicates.ts';
import { classesIn, givenIn, importsOf, propsIn, writes } from '#scripts/evaluate-create/leftovers.ts';
import { unjudged, VERDICTS, type Verdict } from '#scripts/evaluate-create/verdicts.ts';

const FORMS = 'site/src/rulesets/dnd-5e-2024/forms';
const picks = (name: string, field: string) => `
export function ${name}(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const source = (item ?? {}) as Record<string, unknown>;
    return Object.fromEntries(${field}.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]));
  });
}`;

describe('the copies', () => {
  it('counts the exact copies between form modules by their length', () => {
    const side = (name: string, start: number, end: number) => ({ name: `${FORMS}/${name}`, start, end });
    const pair = (lines: number, b = side('b.ts', 5, 5 + lines)) => ({ lines, tokens: 60, firstFile: side('a.ts', 1, lines), secondFile: b });
    const outside = { name: 'site/src/components/create/page/X.tsx', start: 1, end: 12 };
    const read = exactCopies({ duplicates: [pair(9), pair(12), pair(12, outside)], statistics: { total: { sources: 3, lines: 90, clones: 3, duplicatedLines: 33, percentage: 36.7 } } });
    expect(read).toMatchObject({ files: 3, copies: 3, betweenFormsOf10: 1 });
    expect(read.pairs[1]).toEqual({ lines: 12, tokens: 60, a: 'forms/a.ts:1-12', b: 'forms/b.ts:5-17', betweenForms: true });
  });

  it('groups functions that differ only in their names', () => {
    const units = [...unitsIn(`${FORMS}/a.ts`, picks('pickSizes', 'SIZES')), ...unitsIn(`${FORMS}/b.ts`, picks('pickRows', 'ROWS')), ...unitsIn(`${FORMS}/c.ts`, 'export const sum = (list: number[]) => { let total = 0; for (const n of list) { if (n > 0) total += n * 2; else total -= n; } while (total > 100) { total = total / 2 - 1; } return `${total}` + String(total); };')];
    expect(units).toHaveLength(3);
    expect(nearCopies(units).map((group) => group.map((unit) => [unit.name, unit.likeness]))).toEqual([[['pickSizes', 1], ['pickRows', 1]]]);
  });

  it('names what more than one file declares', () => {
    expect(sameNames([{ file: `${FORMS}/a.ts`, text: 'const OWN = 1;\nconst A = 2;' }, { file: `${FORMS}/b.ts`, text: '\nconst OWN = 3;' }])).toEqual({ OWN: ['forms/a.ts:1', 'forms/b.ts:2'] });
  });
});

describe('the hand-written lists', () => {
  const known = [
    { name: 'phrases.json coin', values: ['cp', 'sp', 'gp'], words: { cp: 'CP', sp: 'SP', gp: 'GP' } },
    { name: 'coin.schema.json unit', values: ['cp', 'sp', 'gp'] },
  ];
  it('finds a list of the ruleset’s values, its words, and what it leaves out', () => {
    const lists = handLists(`${FORMS}/a.ts`, "const UNITS = [{ value: 'cp', label: 'CP' }, { value: 'sp', label: 'Silver' }, { value: 'gp', label: 'GP' }];\nconst OTHER = ['cp', 'sp', 'xp'];", known);
    expect(lists).toEqual([{ at: 'forms/a.ts:1', name: 'UNITS', values: ['cp', 'sp', 'gp'], repeats: 'phrases.json coin', whole: true, otherWords: ['sp: Silver, not SP'] }]);
  });
});

describe('the leftovers', () => {
  it('reads what a file imports, by the file and the name', () => {
    expect(importsOf(`${FORMS}/a.ts`, "import x, { pick as p } from './b.ts';\nimport { h } from '#site/lib/c.ts';\nconst d = () => import('./e.ts');")).toEqual([`${FORMS}/b.ts#pick`, 'site/src/lib/c.ts#h', `${FORMS}/e.ts#*`]);
    expect(importsOf('site/src/pages/a.astro', "---\nimport { one } from '#lib/two.ts';\n---\n<p>import</p>")).toEqual(['lib/two.ts#one']);
  });

  it('reads a component’s props, and those its uses give, in a spread too', () => {
    const source = 'interface BoxProps { label: string; class?: string }\nexport function Box({ label }: BoxProps) { return <i>{label}</i>; }';
    expect(propsIn('Box.tsx', source).map((p) => `${p.component}.${p.name}`)).toEqual(['Box.label', 'Box.class']);
    expect(givenIn('Use.tsx', "const a = <Box label=\"x\" {...(on && { path: 'p' })} />;")).toEqual([['Box', 'label'], ['Box', 'path']]);
  });

  it('counts a class named whole, or built from its prefix', () => {
    expect([...classesIn('.a-row { color: red; &.is-on { color: blue; } }\n@media print { .b { color: red; } }')]).toEqual([['a-row', 1], ['is-on', 1], ['b', 2]]);
    expect(writes('class="a-row b"', 'a-row')).toBe(true);
    expect(writes('class={`cell--${kind}`}', 'cell--class')).toBe(true);
    expect(writes('class="a-row-wide" id={`card-${path}`}', 'a-row')).toBe(false);
    expect(writes('id={`card-${path}`}', 'card-row')).toBe(false);
  });
});

describe('the verdicts', () => {
  it('names the pairs no verdict covers, and the keys that match none', () => {
    const verdict = (covers: string[]): Verdict => ({ id: 'M-1', what: '', places: '', verdict: 'keep', keep: '', covers });
    const measured = { exact: { pairs: [{ a: 'forms/a.ts:1-9', b: 'forms/b.ts:2-10' }] }, near: [[{ name: 'pick' }, { name: 'pickObject' }]], sameNames: { OWN: [] }, lists: [{ at: 'forms/a.ts:3', name: 'UNITS', repeats: 'phrases.json coin' }] };
    expect(unjudged(measured, [verdict(['exact:forms .ts', 'near:pickObject', 'name:GONE'])])).toEqual({ pairs: 4, without: ['name:OWN', 'list:forms/a.ts UNITS'], unmatched: ['name:GONE'] });
  });

  it('gives every merge a risk and a place in the order, and every verdict its reason', () => {
    const merges = VERDICTS.filter((v) => v.verdict === 'merge');
    expect(merges.map((v) => v.order)).toEqual(merges.map((_, i) => i + 1));
    expect(merges.filter((v) => !v.risk)).toEqual([]);
    expect(VERDICTS.filter((v) => !v.keep || !v.places)).toEqual([]);
  });
});
