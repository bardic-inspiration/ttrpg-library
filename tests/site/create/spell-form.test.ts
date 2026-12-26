// The spell page form (docs/site/create.md#the-spell-form): a blank spell is valid once written,
// every field renders on the sheet and margin, level swaps cantrip upgrade for higher levels,
// range/duration kind changes clean up forbidden fields, and suggestions render in place.
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { SuggestContext, type SuggestEnv } from '#site/components/create/suggest-env.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { controlOf } from '#site/rulesets/dnd-5e-2024/forms/spell.ts';
import { withDurationKind, withRangeKind, withRangeUnit } from '#site/rulesets/dnd-5e-2024/forms/spell-sheet.tsx';
import type { PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, fixtures } from './helpers.ts';

const form = forms.spell as PageFormModule;
const fire = fixtures.find((f) => f.type === 'spell' && f.id === 'fire-bolt')!.entry;
const dragon = fixtures.find((f) => f.type === 'spell' && f.id === 'summon-dragon')!.entry;
const meta = { ruleset: fire.ruleset, type: fire.type, id: 'test-spell', author: fire.author, meta: fire.meta };

function renderPage(draft = form.toDraft(fire), suggestEnv?: SuggestEnv) {
  const page = h(PageForm, {
    form,
    type: 'spell',
    draft,
    onChange: () => {},
    library: [{ type: 'class', id: 'wizard', name: 'Wizard' }],
    author: 'Test',
    onAuthorChange: () => {},
    problems: [],
    phone: false,
  });
  if (suggestEnv) return renderToString(h(SuggestContext.Provider, { value: suggestEnv }, page));
  return renderToString(page);
}

describe('the spell form', () => {
  it('uses the page layout and takes parts', () => {
    expect(form.layout).toBe('page');
    expect(form.takesParts).toBe(true);
    expect(form.marginPanels?.map((panel) => panel.title)).toEqual(['Stat blocks']);
  });

  it('opens a blank spell that is valid once named and given an effect', () => {
    const blank = form.blank!();
    const draft = { ...blank, name: 'Test Spark', summary: 'A test spell, for the form.', stats: { ...(blank.stats as object), effect: 'A spark leaps out.' } };
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    expect(checkEntry(form.toEntry(draft, meta), context).filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('renders the sheet controls and margin Stat blocks panel on an opened spell', () => {
    const html = renderPage(form.toDraft(dragon));
    for (const path of ['name', 'level', 'school', 'castingTime.unit', 'ritual', 'range', 'components.v', 'components.s', 'components.m', 'duration', 'effect', 'higherLevels']) {
      expect(html, path).toContain(`data-control-path="${path}"`);
    }
    expect(html).toContain('Stat blocks');
    expect(html).toContain('Draconic Spirit');
  });

  it('swaps the cantrip upgrade box for higher levels when level changes from Cantrip to 1', () => {
    const cantripDraft = form.toDraft(fire);
    const cantripHtml = renderPage(cantripDraft);
    expect(cantripHtml).toContain('data-control-path="cantripUpgrade"');
    expect(cantripHtml).not.toContain('data-control-path="higherLevels"');

    // With no upgrade text: a box holding text the new level doesn't use stays (kept-values.test.ts).
    const { cantripUpgrade: _upgrade, ...stats } = cantripDraft.stats as SpellStats;
    const leveledDraft = { ...cantripDraft, stats: { ...stats, level: 1 } };
    const leveledHtml = renderPage(leveledDraft);
    expect(leveledHtml).toContain('data-control-path="higherLevels"');
    expect(leveledHtml).not.toContain('data-control-path="cantripUpgrade"');
  });

  it('drops forbidden fields and starts required ones when range or duration kind changes', () => {
    const dist = withRangeKind({ kind: 'self', area: { shape: 'cone', size: 15 } }, 'distance');
    expect(dist).toEqual({ kind: 'distance', feet: 60, area: { shape: 'cone', size: 15 } });
    const touch = withRangeKind({ kind: 'distance', feet: 60 }, 'touch');
    expect(touch).toEqual({ kind: 'touch' });

    const timed = withDurationKind({ kind: 'instantaneous', concentration: true }, 'timed');
    expect(timed).toEqual({ kind: 'timed', concentration: true, amount: 1, unit: 'minute' });
    const instant = withDurationKind({ kind: 'timed', concentration: false, amount: 1, unit: 'hour', upTo: true }, 'instantaneous');
    expect(instant).toEqual({ kind: 'instantaneous', concentration: false });
  });

  it('starts the distance again when feet become miles, and keeps the area', () => {
    const feet = { kind: 'distance' as const, feet: 60, area: { shape: 'cone' as const, size: 15 } };
    expect(withRangeUnit(feet, 'miles')).toEqual({ kind: 'distance', miles: 1, area: { shape: 'cone', size: 15 } });
    expect(withRangeUnit({ kind: 'distance', miles: 500 }, 'feet')).toEqual({ kind: 'distance', feet: 60 });
    expect(withRangeUnit(feet, 'feet')).toEqual(feet);
  });

  it('renders the level suggestion chip beside level and the percentile strip under effect', () => {
    const env: SuggestEnv = {
      field: (name) =>
        name === 'level'
          ? {
              chips: [{ id: 'spell:level', field: 'level', kind: 'level', facts: { target: '8d6–10d6', actual: '1d10', estimate: '1', chosen: '9' } }],
              percentile: { text: 'Damage 28 · 50th percentile at level 3', value: 28, result: { percentile: 50, values: [14, 28, 42], peers: 3 } },
            }
          : { chips: [] },
      dismiss: () => {},
    };
    const html = renderPage(form.toDraft(fire), env);
    expect(html).toContain('suggest__item');
    expect(html).toContain('Damage 28 · 50th percentile at level 3');
    // Chip sits in the header beside level; percentile strip sits in the flow under effect.
    expect(html.indexOf('suggest__item')).toBeLessThan(html.indexOf('data-control-path="effect"'));
    expect(html.indexOf('suggest-strip')).toBeGreaterThan(html.indexOf('data-control-path="effect"'));
  });

  it('maps spell problem paths to control paths', () => {
    expect(controlOf('stats.level: must be >= 0')).toBe('level');
    expect(controlOf('stats.castingTime.trigger: must not be empty')).toBe('castingTime.trigger');
    expect(controlOf('stats.range.feet: must be >= 1')).toBe('range.distance');
    expect(controlOf('stats.components.m.text: must not be empty')).toBe('components.m.text');
    expect(controlOf('stats.higherLevels: x')).toBe('higherLevels');
    expect(controlOf('stats.statBlocks[0].name: must not be empty')).toBe('statBlocks.0');
    expect(controlOf('name: must not be empty')).toBe('name');
  });
});
