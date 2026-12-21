// The create page's problems (docs/site/create.md#problems): the validator's messages on the draft's entry, and round-trip loss.
import { describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { loadCheckContext } from '../../../scripts/validate/context.ts';
import { metaFor, idFor } from '#site/lib/create/meta.ts';
import { draftProblems, linkedKeys, lostPaths, roundTripLoss } from '#site/lib/create/problems.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { FormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { rulesetModule } from '#site/lib/data/library.ts';
import { checkBundle, fixtures, read, RULESET } from './helpers.ts';
import type { Entry } from '#site/lib/data/library.ts';

const registry = registryJson as unknown as Registry;
const context = (names: string[] = []) => contextFromBundle(checkBundle(), rulesetModule(RULESET), registry, new Set(names));
const troll = fixtures.find((f) => f.id === 'troll')!.entry;

describe('problems', () => {
  it('reads clean for a valid entry the form keeps whole', () => {
    expect(draftProblems({ ...troll, meta: { ...troll.meta, source: { kind: 'user' } }, author: 'Someone', name: 'Cave Troll', id: 'cave-troll' }, context(), roundTripLoss(troll, forms.creature!))).toEqual([]);
  });

  it('shows the validator’s own message for an invalid draft', async () => {
    const bad = { ...troll, name: '' };
    const browser = draftProblems(bad, context()).map((issue) => issue.message);
    const node = (await import('#lib/check/index.ts')).checkEntry(bad, (await loadCheckContext(RULESET))!).map((issue) => issue.message);
    expect(browser.length).toBeGreaterThan(0);
    expect(browser).toEqual(node);
  });

  it('refuses an SRD name and a taken name, as the validator does', () => {
    const custom = { ...troll, author: 'Someone', meta: { ...troll.meta, source: { kind: 'user' } } };
    expect(draftProblems(custom, context()).map((i) => i.message).join('\n')).toMatch(/SRD name/);
    expect(draftProblems({ ...custom, name: 'Cave Troll' }, context(['Cave Troll'])).map((i) => i.message).join('\n')).toMatch(/Cave Troll/);
  });

  it('runs the checks that read the rules data, as the validator does', () => {
    const armor = read('content', RULESET, 'item', 'adamantine-armor.json') as Entry;
    const custom = { ...armor, name: 'Glassteel Armor', id: 'glassteel-armor', author: 'Someone', meta: { ...armor.meta, source: { kind: 'user' } } };
    expect(draftProblems(custom, context())).toEqual([]);
    const grouped = { ...custom, stats: { ...(custom.stats as object), baseItem: { oneOf: [{ ref: 'equipment/medium-armor' }] } } };
    expect(draftProblems(grouped, context()).map((i) => i.message)).toEqual(['stats.baseItem.oneOf[0]: equipment/medium-armor is a group; name groups under "any"']);
  });

  it('runs the link checks on every form’s blank draft without failing', () => {
    const checks = context();
    for (const [type, form] of Object.entries(forms)) {
      const draft = form.blank?.();
      if (!draft) continue;
      const meta = { ruleset: RULESET, type, id: 'blank', author: 'x', meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } } };
      const entry = form.toEntry(draft, meta);
      expect(linkedKeys(entry, checks), type).toEqual([]);
      expect(draftProblems(entry, checks, [], [], []).length, type).toBeGreaterThan(0);
    }
  });

  it('counts a background’s feat that isn’t an origin feat, read from the library', () => {
    const acolyte = read('content', RULESET, 'background', 'acolyte.json') as Entry;
    const grappler = read('content', RULESET, 'feat', 'grappler.json') as Entry;
    const custom = { ...acolyte, stats: { ...(acolyte.stats as object), feat: { ref: 'feat/grappler' } } };
    expect(linkedKeys(custom, context())).toEqual(['feat/grappler']);
    expect(forms.background!.links!(forms.background!.toDraft(custom))).toEqual(['feat/grappler']);
    expect(draftProblems(custom, context(), [], [], [grappler]).map((i) => i.message).join('\n')).toContain('origin feat');
  });

  it('counts a field the form drops as a problem', () => {
    const dropping: Pick<FormModule, 'toDraft' | 'toEntry'> = {
      toDraft: (entry) => forms.creature!.toDraft(entry),
      toEntry: (draft, meta) => {
        const entry = forms.creature!.toEntry(draft, meta);
        const { summary: _summary, ...rest } = entry;
        return { ...rest, summary: '' } as typeof entry;
      },
    };
    const loss = roundTripLoss(troll, dropping);
    expect(loss).toHaveLength(1);
    expect(loss[0]!.message).toMatch(/^summary: /);
    expect(draftProblems(troll, context(), loss).length).toBeGreaterThan(0);
  });

  it('names the paths of lost values', () => {
    expect(lostPaths({ a: [1, { b: 2 }], c: 3 }, { a: [1, { b: 9 }], c: 3 })).toEqual(['a[1].b']);
    expect(lostPaths({ a: 1 }, {})).toEqual(['a']);
    expect(lostPaths({ a: 1 }, { a: 1, extra: true })).toEqual([]);
  });

  it('checks components, listing rules, and component round-trip loss', () => {
    const dwarf = read('content', RULESET, 'species', 'dwarf.json') as Entry;
    const traits = (['dwarf-darkvision', 'dwarf-dwarven-resilience', 'dwarf-dwarven-toughness', 'dwarf-stonecunning'] as const).map(
      (id) => read('content', RULESET, 'species-trait', `${id}.json`) as Entry,
    );
    const { source: _source, ...withoutSource } = dwarf;
    const customParent: Entry = {
      ...withoutSource,
      id: 'stonefolk',
      name: 'Stonefolk',
      author: 'Someone',
      meta: { ...dwarf.meta, source: { kind: 'user' } },
      stats: {
        ...(dwarf.stats as object),
        traits: traits.map((t) => ({ ref: `species-trait/${t.id.replace(/^dwarf-/, 'stonefolk-')}` })),
      },
    };
    const customTraits: Entry[] = traits.map((t) => {
      const { source: _s, ...rest } = t;
      return {
        ...rest,
        id: t.id.replace(/^dwarf-/, 'stonefolk-'),
        author: 'Someone',
        meta: { ...t.meta, source: { kind: 'user' } },
      } as Entry;
    });
    expect(draftProblems(customParent, context(), [], customTraits)).toEqual([]);

    // Mismatched author and unlisted component both report with the component's name prefix.
    const badAuthor = [{ ...customTraits[0]!, author: 'Other' }, ...customTraits.slice(1)];
    const authorIssues = draftProblems(customParent, context(), [], badAuthor).map((i) => i.message);
    expect(authorIssues.some((m) => m.startsWith('Darkvision: author:'))).toBe(true);

    // Component round-trip loss opens with the component's name.
    const droppingForm: Pick<FormModule, 'toDraft' | 'toEntry' | 'components'> = {
      toDraft: (e) => ({ name: e.name, summary: e.summary, stats: e.stats, rest: {} }),
      toEntry: (d, m) => ({ ...m, name: d.name, summary: d.summary, stats: d.stats }) as Entry,
      components: [
        {
          type: 'species-trait',
          toDraft: (entries) => entries,
          toEntries: (entries) => entries.map((e, i) => (i === 0 ? { ...e, stats: {} } : e)),
        },
      ],
    };
    const compLoss = roundTripLoss(dwarf, droppingForm, traits);
    expect(compLoss.some((i) => i.message.startsWith('Darkvision: stats.text:'))).toBe(true);
  });
});

describe('a saved draft’s envelope', () => {
  it('writes the id from the name, the author, and the user source kind', () => {
    const meta = metaFor({ ruleset: RULESET, type: 'creature', name: 'Cave Troll', author: 'Me', now: new Date('2026-05-06T12:00:00Z') });
    expect(meta).toEqual({ ruleset: RULESET, type: 'creature', id: 'cave-troll', author: 'Me', meta: { createdAt: '2026-05-06', source: { kind: 'user' } } });
  });

  it('keeps the id and creation date once saved', () => {
    const meta = metaFor({ ruleset: RULESET, type: 'creature', name: 'Renamed', author: 'Me', saved: { id: 'cave-troll', createdAt: '2026-01-01' } });
    expect(meta.id).toBe('cave-troll');
    expect(meta.meta.createdAt).toBe('2026-01-01');
    expect(idFor('')).toBe('untitled');
  });
});
