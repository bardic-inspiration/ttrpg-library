import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { RulesData } from '#lib/rules.ts';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkEntry } from '#lib/check/index.ts';
import { validateLibrary } from '#scripts/validate/index.ts';
import { loadCheckContext } from '#scripts/validate/context.ts';
import { FIXTURES, cinderHound, frostLance, tempLibrary, wandOfFrostLances } from '#tests/support/helpers.ts';

const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

let rulesCache: Promise<RulesData | undefined> | undefined;
/** The ruleset's rules data, which the checks of equipment and conditions read. */
const rulesData = () => (rulesCache ??= emptyLibrary().then((dir) => validateLibrary(dir)).then((r) => r.rules.find((d) => d.ruleset === 'dnd-5e-2024')));
const emptyLibrary = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ttrpg-empty-'));
  temps.push(dir);
  return dir;
};
const context = async (names: string[] = []) => (await loadCheckContext('dnd-5e-2024', { names: new Set(names), rules: await rulesData() }))!;
const errors = (issues: { level: string; message: string }[]) => issues.filter((i) => i.level === 'error').map((i) => i.message);

/** Fixtures whose broken thing is across entries or files, so one entry alone can't show it. */
const NOT_ENTRY_ALONE = new Set(['condition-name-of-primitive', 'equipment-group-not-leaf']);

describe('checkEntry', () => {
  it('passes the valid example entries', async () => {
    const ctx = await context();
    for (const entry of await Promise.all([cinderHound(), frostLance(), wandOfFrostLances()])) {
      expect(errors(checkEntry(entry, ctx))).toEqual([]);
    }
  });

  it('reports what the validator reports for each invalid fixture', async () => {
    const ctx = await context();
    const names = (await readdir(join(FIXTURES, 'invalid'))).map((f) => f.replace(/\.json$/, '')).filter((n) => !n.startsWith('balance-'));
    const cross: string[] = [];
    for (const name of names) {
      const entry = JSON.parse(await readFile(join(FIXTURES, 'invalid', `${name}.json`), 'utf8'));
      if (NOT_ENTRY_ALONE.has(name) || entry.ruleset !== 'dnd-5e-2024') continue;
      const others = (await Promise.all([cinderHound(), frostLance(), wandOfFrostLances()])).filter((e) => !(e.type === entry.type && e.id === entry.id));
      const lib = await tempLibrary([...others, entry]);
      temps.push(lib.repo);
      const validator = (await validateLibrary(lib.content)).errors.map((e) => e.message);
      const found = errors(checkEntry(entry, ctx));
      // Everything the shared check finds is in the validator's output, and an entry with a local problem has it.
      for (const message of found) expect(validator, name).toContain(message);
      if (found.length === 0) cross.push(name);
    }
    // What one entry alone can't show is broken across entries: a ref's target or a class link (the link checks).
    expect(cross.sort()).toEqual(['item-ref-missing-target', 'item-ref-type-mismatch', 'spell-unknown-class']);
  });

  it('refuses a custom entry that takes an SRD name, in any case', async () => {
    const ctx = await context();
    const hound = await cinderHound();
    const issues = (name: string, author = hound.author) => errors(checkEntry({ ...hound, name, author }, ctx));
    expect(issues('Zombie')).toContainEqual(expect.stringMatching(/^name: "Zombie" is an SRD name/));
    expect(issues('zombie')).toContainEqual(expect.stringMatching(/is an SRD name/));
    expect(issues('Fire Zombie')).toEqual([]);
    expect(issues('Zombie', 'publisher')).not.toContainEqual(expect.stringMatching(/is an SRD name/));
  });

  it('refuses a name another entry already has, and warns about a near one', async () => {
    const ctx = await context(['Cinder Hound', 'Ember Wolf']);
    const hound = await cinderHound();
    expect(errors(checkEntry(hound, ctx))).toContainEqual(expect.stringMatching(/already used/));
    const near = checkEntry({ ...hound, name: 'Cinder Hounds' }, ctx);
    expect(near).toContainEqual({ level: 'warning', message: 'name: "Cinder Hounds" is close to "Cinder Hound"' });
    expect(errors(near)).toEqual([]);
  });

  it('accepts an entry whose source kind is user', async () => {
    const ctx = await context();
    const hound = await cinderHound();
    const user = { ...hound, meta: { ...hound.meta, source: { kind: 'user' } } };
    expect(errors(checkEntry(user, ctx))).toEqual([]);
  });
});
