// @vitest-environment happy-dom
// The rules-data editor (docs/site/create.md#page-forms): its table of fields matches `Modifier` and `Grant` in
// `common.schema.json`, a new row of every kind validates, and every library value renders and survives an edit beside it.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import RulesDataEditor, { type TrainingData } from '#site/components/create/page/RulesDataEditor.tsx';
import { blankRow, changeKind, GRANT_TABLE, MODIFIER_TABLE, type RuleKind, type RuleRow } from '#site/components/create/page/rules-fields.ts';
import { read, RULESET } from './helpers.ts';

interface Branch {
  properties: Record<string, unknown> & { kind: { const: string } };
  required: string[];
  oneOf?: { required?: string[]; anyOf?: { required: string[] }[]; not?: { required?: string[]; anyOf?: { required: string[] }[] } }[];
}
const schema = read('rulesets', RULESET, 'schemas', 'common.schema.json') as { $id: string; $defs: Record<string, { oneOf: Branch[] }> };

const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema(schema);
const validator = (def: string) => ajv.compile({ $ref: `${schema.$id}#/$defs/${def}` });

const TABLES = [
  ['Modifier', MODIFIER_TABLE],
  ['Grant', GRANT_TABLE],
] as const;

const sorted = (list: readonly string[]) => [...list].sort();
const names = (parts: { required?: string[]; anyOf?: { required: string[] }[] } | undefined) => [...(parts?.required ?? []), ...(parts?.anyOf ?? []).flatMap((a) => a.required)];

describe.each(TABLES)('the %s table and its schema', (def, table: readonly RuleKind[]) => {
  const branches = schema.$defs[def]!.oneOf;
  it('lists every kind', () => {
    expect(sorted(table.map((s) => s.kind))).toEqual(sorted(branches.map((b) => b.properties.kind.const)));
  });

  it.each(branches.map((b) => [b.properties.kind.const, b] as const))('%s: has every field, required as the schema has it', (kind, branch) => {
    const spec = table.find((s) => s.kind === kind)!;
    expect(sorted(spec.fields.map((f) => f.name))).toEqual(sorted(Object.keys(branch.properties).filter((p) => p !== 'kind')));
    const inSides = spec.sides?.flatMap((s) => s.fields) ?? [];
    expect(sorted(spec.fields.filter((f) => !f.optional && !inSides.includes(f.name)).map((f) => f.name))).toEqual(
      sorted(branch.required.filter((r) => r !== 'kind')),
    );
    expect(spec.sides?.length ?? 0).toBe(branch.oneOf?.length ?? 0);
    for (const alternative of branch.oneOf ?? []) {
      const own = names(alternative);
      const side = spec.sides!.find((s) => own.every((n) => s.fields.includes(n)))!;
      expect(side, `a side holds ${own.join(', ')}`).toBeTruthy();
      const forbidden = names(alternative.not);
      for (const name of forbidden) expect(side.fields).not.toContain(name);
      const need = alternative.anyOf ? alternative.anyOf.flatMap((a) => a.required) : (spec.anyOf && own.length === 0 ? spec.anyOf : undefined);
      if (need) expect(sorted(spec.anyOf!)).toEqual(sorted(need));
      else expect(sorted(spec.fields.filter((f) => side.fields.includes(f.name) && !f.optional).map((f) => f.name))).toEqual(sorted(own));
    }
  });

  it.each(table.map((s) => s.kind))('%s: a new row validates', (kind) => {
    const validate = validator(def);
    const row = blankRow(table, kind);
    expect(validate(row), JSON.stringify(validate.errors)).toBe(true);
  });

  it('a change from any kind to any other starts a valid row', () => {
    const validate = validator(def);
    for (const from of table) {
      for (const side of from.sides ?? [undefined]) {
        const row = { ...blankRow(table, from.kind), ...(side?.blank as object) };
        for (const to of table) {
          const next = changeKind(table, row, to.kind);
          expect(validate(next), `${from.kind} → ${to.kind}: ${JSON.stringify(next)}`).toBe(true);
        }
      }
    }
  });
});

describe('changing a row’s kind', () => {
  it('keeps only the fields both kinds share', () => {
    const row = { kind: 'ac-bonus', value: 'wis', min: 1, while: ['unarmored'] };
    expect(changeKind(MODIFIER_TABLE, row, 'attack-bonus')).toEqual({ kind: 'attack-bonus', weapon: 'melee', value: 'wis', min: 1, while: ['unarmored'] });
    expect(changeKind(MODIFIER_TABLE, row, 'speed-mode')).toEqual({ kind: 'speed-mode', modes: ['climb'], while: ['unarmored'] });
    expect(changeKind(MODIFIER_TABLE, { kind: 'ac-bonus', byLevel: { '3': 2 } }, 'save-bonus')).toEqual({ kind: 'save-bonus', byLevel: { '3': 2 } });
  });
});

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

/** Every `modifiers`, `grants`, and `training` value in the library, outside items, whose modifiers have their own schema. */
function libraryValues() {
  const found: { where: string; kind: 'modifiers' | 'grants' | 'training'; value: unknown }[] = [];
  const walk = (value: unknown, where: string) => {
    if (Array.isArray(value)) return value.forEach((v, i) => walk(v, `${where}[${i}]`));
    if (!value || typeof value !== 'object') return;
    for (const [key, v] of Object.entries(value)) {
      const at = `${where}.${key}`;
      if (key === 'modifiers') found.push({ where: at, kind: 'modifiers', value: v });
      else if (key === 'grants' && Array.isArray(v)) found.push({ where: at, kind: 'grants', value: v });
      else if (key === 'grants' || key === 'training') {
        for (const [side, rows] of Object.entries(v as object)) found.push({ where: `${at}.${side}`, kind: key, value: rows });
      } else walk(v, at);
    }
  };
  const base = join(process.cwd(), 'content', RULESET);
  for (const type of readdirSync(base).filter((t) => t !== 'item' && t !== 'creature')) {
    for (const file of readdirSync(join(base, type))) walk((read('content', RULESET, type, file) as { stats: unknown }).stats, `${type}/${file}`);
  }
  return found;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('every library value', () => {
  it('renders with a control for each field, and stays as it was when a row is added beside it', async () => {
    const values = libraryValues();
    expect(values.length).toBeGreaterThan(50);
    for (const { where, kind, value } of values) {
      let current: unknown = value;
      let changes = 0;
      function Harness() {
        const [now, setNow] = useState<unknown>(value);
        return h(RulesDataEditor, { kind, value: now, onChange: (next: unknown) => { changes++; current = next; setNow(next); } } as never);
      }
      root = document.createElement('div');
      document.body.appendChild(root);
      render(h(Harness, {}), root);
      await flush();
      expect(changes, `${where} renders without a change`).toBe(0);

      if (kind !== 'training') {
        const table = kind === 'modifiers' ? MODIFIER_TABLE : GRANT_TABLE;
        (value as RuleRow[]).forEach((row, i) => {
          const noun = kind === 'modifiers' ? 'Modifier' : 'Grant';
          const group = root!.querySelector<HTMLElement>(`[aria-label="${noun} ${i + 1}"]`)!;
          expect(group, `${where} row ${i + 1}`).toBeTruthy();
          const spec = table.find((s) => s.kind === row.kind)!;
          for (const field of spec.fields.filter((f) => row[f.name] !== undefined)) {
            expect(group.textContent, `${where} row ${i + 1} shows ${field.name}`).toContain(field.label);
          }
        });
      }

      // Training takes each group once, so what is added beside it is a chip not yet pressed; a table takes a row.
      const add =
        kind === 'training'
          ? root.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')
          : [...root.querySelectorAll<HTMLButtonElement>(':scope > .page-rules-data > .page-ghost-add')].at(-1);
      // A class with every group has nothing left to add.
      expect(add ?? kind === 'training', where).toBeTruthy();
      add?.click();
      await flush();
      if (kind === 'training') {
        const before = value as TrainingData;
        const after = current as TrainingData;
        expect(changes, where).toBe(add ? 1 : 0);
        expect(after.armor, where).toEqual(expect.arrayContaining(before.armor ?? []));
        expect(after.weapons ?? [], where).toEqual(expect.arrayContaining(before.weapons ?? []));
      } else {
        expect((current as unknown[]).slice(0, -1), where).toEqual(value);
      }
      render(null, root);
      root.remove();
      root = undefined;
    }
  }, 60000);
});
