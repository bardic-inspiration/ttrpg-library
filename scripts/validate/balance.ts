// A ruleset's balance targets (docs/rulesets.md#the-ruleset-module): `balance.json` checked against
// schemas/balance.schema.json, plus the ordering a schema can't express.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PROJECT_ROOT, readJson } from './schema.ts';
import { formatErrors, newAjv } from '#lib/check/schema.ts';
import { parseSlot, SLOT_KINDS, SLOT_TOKEN } from '#lib/slots.ts';
import type { FileIssue } from './library.ts';

let validator: ReturnType<ReturnType<typeof newAjv>['compile']> | undefined;

/** The problems in a parsed `balance.json`, each led by its field path. */
export async function balanceProblems(data: unknown): Promise<string[]> {
  validator ??= newAjv().compile((await readJson(join(PROJECT_ROOT, 'schemas/balance.schema.json'))) as object);
  if (!validator(data)) return formatErrors(validator.errors);
  const b = data as { creature: { cr: number; [k: string]: unknown }[]; spell: { level: number; oneTarget: { min: number; max: number }; area: { min: number; max: number } }[]; item: { rarity: string }[] };
  const problems: string[] = [];
  const ranges = ['ac', 'hp', 'attackBonus', 'dpr', 'saveDc'];
  b.creature.forEach((row, i) => {
    if (i > 0 && row.cr <= b.creature[i - 1]!.cr) problems.push(`creature[${i}].cr: rows must be in rising order`);
    for (const key of ranges) {
      const [min, max] = row[key] as [number, number];
      if (min > max) problems.push(`creature[${i}].${key}: min ${min} is above max ${max}`);
    }
  });
  b.spell.forEach((row, i) => {
    if (i > 0 && row.level <= b.spell[i - 1]!.level) problems.push(`spell[${i}].level: rows must be in rising order`);
    for (const key of ['oneTarget', 'area'] as const) {
      if (row[key].min > row[key].max) problems.push(`spell[${i}].${key}: min ${row[key].min} is above max ${row[key].max}`);
    }
  });
  const rarities = ['common', 'uncommon', 'rare', 'very-rare', 'legendary'];
  b.item.forEach((row, i) => {
    if (rarities.indexOf(row.rarity) <= (i > 0 ? rarities.indexOf(b.item[i - 1]!.rarity) : -1)) problems.push(`item[${i}].rarity: rows must be in rising order`);
  });
  return problems;
}

/** Checks `<dir>/balance.json` when the ruleset has one. `rel` is the folder as reports name it. */
export async function checkBalance(dir: string, rel: string): Promise<FileIssue[]> {
  const path = join(dir, 'balance.json');
  if (!existsSync(path)) return [];
  const file = `${rel}/balance.json`;
  let data: unknown;
  try {
    data = await readJson(path);
  } catch (e) {
    return [{ level: 'error', file, message: `invalid JSON: ${(e as Error).message}` }];
  }
  return (await balanceProblems(data)).map((message) => ({ level: 'error' as const, file, message }));
}

let skeletonValidator: ReturnType<ReturnType<typeof newAjv>['compile']> | undefined;

/** The problems in a parsed `skeletons.json`. */
export async function skeletonProblems(data: unknown): Promise<string[]> {
  skeletonValidator ??= newAjv().compile((await readJson(join(PROJECT_ROOT, 'schemas/skeletons.schema.json'))) as object);
  if (!skeletonValidator(data)) return formatErrors(skeletonValidator.errors);
  const ids = new Set<string>();
  const problems: string[] = [];
  (data as { id: string; text: string }[]).forEach((row, i) => {
    if (ids.has(row.id)) problems.push(`[${i}].id: "${row.id}" is used twice`);
    ids.add(row.id);
    for (const [raw, body] of row.text.matchAll(SLOT_TOKEN)) {
      if (!parseSlot(body!)) problems.push(`[${i}].text: ${raw} isn't {slot:<kind>:<label>} with one of the kinds ${SLOT_KINDS.join(', ')}`);
    }
  });
  return problems;
}

/** Checks `<dir>/skeletons.json` when the ruleset has one. */
export async function checkSkeletons(dir: string, rel: string): Promise<FileIssue[]> {
  const path = join(dir, 'skeletons.json');
  if (!existsSync(path)) return [];
  const file = `${rel}/skeletons.json`;
  let data: unknown;
  try {
    data = await readJson(path);
  } catch (e) {
    return [{ level: 'error', file, message: `invalid JSON: ${(e as Error).message}` }];
  }
  return (await skeletonProblems(data)).map((message) => ({ level: 'error' as const, file, message }));
}
