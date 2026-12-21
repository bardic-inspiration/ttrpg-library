// Every line of a creature's stat block carries the path Compare matches it by (docs/site/create.md#fork-and-compare), and
// the static build carries none.
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { Window } from 'happy-dom';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { creatureTarget } from '#site/rulesets/dnd-5e-2024/forms/targets.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { fixtures } from './helpers.ts';

const lookups = lookupsFrom(JSON.parse(JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024')))));
const creatures = fixtures.filter((f) => f.type === 'creature');

function render(id: string, withTarget: boolean) {
  const entry = creatures.find((f) => f.id === id)!.entry;
  const html = renderToString(
    h(StatBlockView, {
      template: 'creature-stat-block',
      entry,
      derived: ruleset.derive('creature', entry.stats) as Record<string, unknown>,
      refs: { names: new Map(), ruleset: entry.ruleset },
      lookups,
      module: ruleset,
      ...(withTarget && { target: creatureTarget(entry) }),
    }),
  );
  const window = new Window();
  window.document.body.innerHTML = html;
  return { html, page: window.document };
}

describe('a creature stat block’s paths', () => {
  it.each(creatures.map((c) => c.id))('cover every top-level line of %s', (id) => {
    const top = [...render(id, true).page.querySelectorAll('.statblock > dl dd, .statblock > .flow .rules-text, .statblock > .action-list .action-list__item, .statblock > .ability-strip')];
    expect(top.length).toBeGreaterThan(3);
    for (const line of top) expect(line.closest('[data-field]'), line.className || line.tagName).not.toBeNull();
  });

  it('reach Elder Nightlord’s third legendary action', () => {
    expect(render('elder-nightlord', true).page.querySelector('[data-field="legendary.2"]')).not.toBeNull();
  });

  it('are absent without a target, as in the static build', () => {
    for (const { id } of creatures) expect(render(id, false).html, id).not.toContain('data-field');
  });
});
