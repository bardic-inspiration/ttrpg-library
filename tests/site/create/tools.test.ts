// The create page's tools (docs/site/create.md#tools): the parts bin takes a part unchanged, a lock keeps a field or item away from
// every tool, and Rescale moves a creature toward another challenge rating.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { balance } from '#rulesets/dnd-5e-2024/balance.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Entry } from '#site/lib/data/library.ts';
import { rescale } from '#site/lib/create/rescale.ts';
import { isLocked, keepLocked, locksOf, partsOf, remapLocks, takePart, takes, toggleLock, whyNot, type Part } from '#site/lib/create/tools.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { checkBundle, fixtures } from './helpers.ts';

const read = (type: string, id: string) => JSON.parse(readFileSync(join(process.cwd(), 'content/dnd-5e-2024', type, `${id}.json`), 'utf8')) as Entry;
const creatures = fixtures.filter((f) => f.type === 'creature');
const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
const errors = (entry: Entry) => checkEntry(entry, context).filter((issue) => issue.level === 'error');
const stats = (draft: { stats: unknown }) => draft.stats as CreatureStats;

/** A value as JSON, with what its text calls the source creature and the taking one read as one word. */
const nameless = (value: unknown, part: Part, to: string): string =>
  part.calls ? JSON.stringify(value).replace(new RegExp(`\\b(${part.calls}|${to})\\b`, 'gi'), '§') : JSON.stringify(value);

describe('the parts bin', () => {
  it("takes the Troll's Regeneration into a draft, leaving the draft it was given alone", () => {
    const troll = read('creature', 'troll');
    const part = partsOf(troll).find((p) => p.name === 'Regeneration')!;
    expect(part.kind).toBe('trait');
    const draft = forms.creature!.blank!();
    const taken = takePart(draft, 'creature', part);
    const original = (troll.stats as CreatureStats).traits!.find((t) => t.name === 'Regeneration')!;
    expect(stats(taken).traits).toEqual([{ ...original, text: (original as { text: string }).text.replace(/\btroll\b/g, 'creature') }]);
    expect(stats(draft).traits).toBeUndefined();
  });

  it('renames the creature in a part’s text, and not an attack that shares its name', () => {
    const part = partsOf(read('creature', 'avalanche-ram')).find((p) => p.name === 'Multiattack')!;
    const named = takePart({ ...forms.creature!.blank!(), name: 'Mossfire Goat' }, 'creature', part);
    expect(stats(named).actions![0]).toMatchObject({ text: 'The goat makes two Ram attacks.' });
    expect(stats(takePart(forms.creature!.blank!(), 'creature', part)).actions![0]).toMatchObject({ text: 'The creature makes two Ram attacks.' });
  });

  it('lists the parts of every kind in a creature, and the stat blocks and spells of spells and items', () => {
    const kinds = new Set(creatures.flatMap((c) => partsOf(c.entry).map((p) => p.kind)));
    for (const kind of ['trait', 'action', 'bonus action', 'reaction', 'legendary action', 'spellcasting']) expect(kinds.has(kind as never)).toBe(true);
    const others = fixtures.filter((f) => f.type !== 'creature').flatMap((f) => partsOf(f.entry).map((p) => p.kind));
    expect(others.every((kind) => kind === 'stat block' || kind === 'spell')).toBe(true);
  });

  it('takes any part of any library entry into a draft that takes its kind, and the result stays valid', () => {
    const library = ['creature', 'spell', 'item'].flatMap((type) => readdirSync(join(process.cwd(), 'content/dnd-5e-2024', type)).map((f) => read(type, f.replace(/\.json$/, ''))));
    const drafts: Record<string, Entry> = Object.fromEntries(fixtures.filter((f) => ['jackal', 'fireball', 'bag-of-holding'].includes(f.id) || f.type !== 'creature').map((f) => [f.type, f.entry]));
    let taken = 0;
    for (const source of library) {
      for (const part of partsOf(source)) {
        for (const type of ['creature', 'spell', 'item']) {
          if (!takes(type, part)) continue;
          const base = drafts[type];
          if (!base) continue;
          const form = forms[type]!;
          const draft = form.toDraft(structuredClone(base));
          const reason = whyNot(draft, type, part);
          if (reason) continue;
          const next = takePart(draft, type, part);
          expect(next).not.toBe(draft);
          const entry = form.toEntry(next, { ruleset: base.ruleset, type, id: base.id, author: base.author, meta: base.meta });
          expect(nameless(entry.stats, part, 'jackal')).toContain(nameless(part.value, part, 'jackal'));
          taken += 1;
        }
      }
    }
    expect(taken).toBeGreaterThan(100);
  });

  it("refuses spellcasting where the draft has it or it is locked, and a kind the type doesn't take", () => {
    const caster = creatures.find((c) => (c.entry.stats as CreatureStats).spellcasting)!.entry;
    const part = partsOf(caster).find((p) => p.kind === 'spellcasting')!;
    const draft = forms.creature!.toDraft(caster);
    expect(whyNot(draft, 'creature', part)).toBe('has-spellcasting');
    expect(whyNot(forms.creature!.blank!(), 'creature', part)).toBeUndefined();
    expect(whyNot(toggleLock(forms.creature!.blank!(), 'spellcasting'), 'creature', part)).toBe('spellcasting-locked');
    expect(whyNot(forms.spell!.blank!(), 'spell', part)).toBe('wrong-kind');
    expect(takePart(draft, 'creature', part)).toBe(draft);
  });

  it('adds a taken legendary action to the draft, starting the legendary actions when it has none', () => {
    const lord = read('creature', 'elder-nightlord');
    const part = partsOf(lord).find((p) => p.kind === 'legendary action')!;
    const taken = takePart(forms.creature!.blank!(), 'creature', part);
    expect(nameless(stats(taken).legendaryActions, part, 'creature')).toBe(nameless({ uses: 3, items: [part.value] }, part, 'creature'));
  });
});

describe('locks', () => {
  it('toggle on a draft and never reach the entry', () => {
    const jackal = creatures.find((c) => c.id === 'jackal')!.entry;
    const form = forms.creature!;
    const draft = toggleLock(form.toDraft(jackal), 'ac');
    expect(isLocked(draft, 'ac')).toBe(true);
    expect(isLocked(toggleLock(draft, 'ac'), 'ac')).toBe(false);
    expect(locksOf(toggleLock(draft, 'ac'))).toEqual([]);
    expect(form.toEntry(draft, { ruleset: jackal.ruleset, type: 'creature', id: jackal.id, author: jackal.author, meta: jackal.meta })).toEqual(jackal);
  });

  it('follow an item that moved, go with one removed, and stay when the item is only edited', () => {
    const base = forms.creature!.toDraft(read('creature', 'troll'));
    const actions = stats(base).actions!;
    const before = toggleLock(base, 'actions.1');
    const moved = remapLocks(before, { ...before, stats: { ...stats(before), actions: [actions[1]!, actions[0]!, ...actions.slice(2)] } });
    expect(locksOf(moved)).toEqual(['actions.0']);
    const removed = remapLocks(before, { ...before, stats: { ...stats(before), actions: [actions[0]!, ...actions.slice(2)] } });
    expect(locksOf(removed)).toEqual([]);
    const edited = remapLocks(before, { ...before, stats: { ...stats(before), actions: actions.map((a, i) => (i === 1 ? { ...a, name: 'Other' } : a)) } });
    expect(locksOf(edited)).toEqual(['actions.1']);
  });

  it('put a locked field back after a tool changed it', () => {
    const before = toggleLock(forms.creature!.toDraft(read('creature', 'troll')), 'ac');
    const after = { ...before, stats: { ...stats(before), ac: { value: 3 }, hitDice: 1 } };
    const kept = keepLocked(before, after);
    expect(stats(kept).ac).toEqual(stats(before).ac);
    expect(stats(kept).hitDice).toBe(1);
  });
});

describe('rescale', () => {
  const crs = balance.creature.map((r) => r.cr);
  const shifted = (cr: number) => [-3, 3].flatMap((step) => {
    const at = crs.indexOf(cr) + step;
    return at >= 0 && at < crs.length ? [crs[at]!] : [];
  });

  for (const { id, entry } of creatures) {
    it(`moves ${id} to CR ±3 within one step of the target, valid and with locks kept`, () => {
      const form = forms.creature!;
      const from = entry.stats as CreatureStats;
      for (const target of shifted(from.cr)) {
        for (const locked of [[], ['ac', 'actions.0'], ['abilities', 'hitDice', 'bonusActions.0']]) {
          const result = rescale(from, target, balance, tables, (path) => locked.includes(path));
          expect(result.stats.cr).toBe(target);
          const steps = Math.abs(crs.indexOf(result.estimate.cr) - crs.indexOf(target));
          if (locked.length === 0) expect(steps, `${id} to CR ${target}: ${JSON.stringify(result.changes)}`).toBeLessThanOrEqual(1);
          const written = form.toEntry({ ...form.toDraft(entry), stats: result.stats }, { ruleset: entry.ruleset, type: 'creature', id: entry.id, author: entry.author, meta: entry.meta });
          expect(errors(written)).toEqual([]);
          for (const path of locked) {
            const [key, index] = path.split('.') as [keyof CreatureStats, string?];
            const at = (s: CreatureStats) => (index === undefined ? s[key] : (s[key] as unknown[] | undefined)?.[Number(index)]);
            expect(at(result.stats), `${id}: ${path}`).toEqual(at(from));
          }
        }
        expect(from.cr).not.toBe(target);
      }
    });
  }

  it('changes inputs only and leaves the stats it was given alone', () => {
    const troll = structuredClone(read('creature', 'troll').stats) as CreatureStats;
    const copy = structuredClone(troll);
    const result = rescale(troll, 10, balance, tables);
    expect(troll).toEqual(copy);
    expect(result.changes.length).toBeGreaterThan(0);
    expect(result.changes[0]!.label).toBe('Challenge rating');
  });

  it('keeps an AC that comes from armor, and says so', () => {
    const armor = [{ key: 'equipment/plate-armor', name: 'Plate Armor', ac: 18 }];
    const troll = { ...(read('creature', 'troll').stats as CreatureStats), ac: { value: 18, note: 'plate armor' } };
    const result = rescale(troll, 1, balance, tables, () => false, armor);
    expect(result.stats.ac.value).toBe(18);
    expect(result.changes.map((c) => c.label)).not.toContain('Armor Class');
    expect(result.kept).toEqual({ ac: 18, gives: 18, armor: ['plate armor'] });
    const off = rescale({ ...troll, ac: { value: 16, note: 'plate armor' } }, 1, balance, tables, () => false, armor);
    expect(off.stats.ac.value).toBe(16);
    expect(off.kept).toMatchObject({ ac: 16, gives: 18 });
  });

  it('changes nothing for a creature already inside the target row', () => {
    const once = rescale(read('creature', 'troll').stats as CreatureStats, 8, balance, tables);
    const again = rescale(once.stats, 8, balance, tables);
    expect(again.changes).toEqual([]);
    expect(again.stats).toEqual(once.stats);
  });
});
