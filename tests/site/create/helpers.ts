import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { CheckBundle } from '#lib/check/bundle.ts';
import { objectRefs } from '#lib/refs.ts';
import type { Entry } from '#site/lib/data/library.ts';

const ROOT = process.cwd();
export const read = (...path: string[]): unknown => JSON.parse(readFileSync(join(ROOT, ...path), 'utf8'));

export const RULESET = 'dnd-5e-2024';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Picks an option of a combobox as its user does: types its name and presses Enter. */
export async function pickOption(box: HTMLInputElement, name: string): Promise<void> {
  box.focus();
  box.value = name;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await settle();
}

/** Chooses a die, or `Fixed amount, no roll`, from a drawn-die menu. */
export async function pickDie(root: HTMLElement, label: string, die: string): Promise<void> {
  const menu = [...root.querySelectorAll<HTMLElement>('.page-die-pick')].find((m) => m.querySelector('.page-die-pick__trigger .visually-hidden')?.textContent === `${label}: `)!;
  menu.querySelector('button')!.click();
  await settle();
  menu.querySelector<HTMLButtonElement>(`.menu__item[aria-label="${die}"]`)!.click();
  await settle();
}

/** The options a combobox offers, by name, with nothing typed. */
export async function offeredBy(box: HTMLInputElement): Promise<{ options: string[]; groups: string[] }> {
  box.focus();
  box.click();
  await settle();
  const list = document.getElementById(box.getAttribute('aria-controls')!);
  const found = {
    // A library search's option prints the entry's type after its name.
    options: [...(list?.querySelectorAll('[role="option"]') ?? [])].map((o) => (o.querySelector('.entry-row__name') ?? o).textContent ?? ''),
    groups: [...(list?.querySelectorAll('.option-list__group') ?? [])].map((g) => g.textContent ?? ''),
  };
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  await settle();
  return found;
}

export const set1 = read('tests/fixtures/create/set-1.json') as { ruleset: string; ids: Record<string, string[]> };

/** The set-1 fixtures, as the library's files have them. */
export const fixtures = Object.entries(set1.ids).flatMap(([type, ids]) =>
  ids.map((id) => ({ type, id, entry: read('content', RULESET, type, `${id}.json`) as Entry })),
);

const COMPONENT_TYPES = new Set(['class-feature', 'class-option', 'species-trait']);

/** Loads a parent entry's listed component files in the order its stats list them. */
export function loadComponentsFor(parent: Entry): Entry[] {
  return objectRefs(parent.stats)
    .filter((ref) => COMPONENT_TYPES.has(ref.ref.split('/')[0]!))
    .map((ref) => {
      const [type, id] = ref.ref.split('/') as [string, string];
      return read('content', RULESET, type, `${id}.json`) as Entry;
    });
}

/** The check bundle `data/<ruleset>/check.json` serves, built from the same files. */
export function checkBundle(): CheckBundle {
  const dir = join(ROOT, 'rulesets', RULESET, 'schemas');
  const stats = Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith('.schema.json'))
      .map((file) => [file.replace(/\.schema\.json$/, ''), read('rulesets', RULESET, 'schemas', file) as object]),
  );
  return {
    envelope: read('schemas/envelope.schema.json') as object,
    component: read('schemas/component.schema.json') as object,
    stats,
    blocklist: read('config/blocklist.json') as string[],
    manifest: read('rulesets', RULESET, 'srd-manifest.json') as CheckBundle['manifest'],
    rules: rulesOf(RULESET),
  };
}

/** A ruleset's rules primitives and groups, read from `rulesets/<ruleset>/rules/` as the bundle carries them. */
function rulesOf(ruleset: string): NonNullable<CheckBundle['rules']> {
  const dir = join(ROOT, 'rulesets', ruleset, 'rules');
  const types = ((read('rulesets', ruleset, 'ruleset.json') as { rules?: { type: string }[] }).rules ?? []).map((r) => r.type);
  const groups = Object.fromEntries(
    types.filter((type) => existsSync(join(dir, `${type}-groups.json`))).map((type) => [type, read('rulesets', ruleset, 'rules', `${type}-groups.json`)]),
  ) as NonNullable<CheckBundle['rules']>['groups'];
  const primitives = types.flatMap((type) =>
    (existsSync(join(dir, type)) ? readdirSync(join(dir, type)) : [])
      .filter((file) => file.endsWith('.json'))
      .map((file) => read('rulesets', ruleset, 'rules', type, file)),
  ) as NonNullable<CheckBundle['rules']>['primitives'];
  return { primitives, groups };
}
