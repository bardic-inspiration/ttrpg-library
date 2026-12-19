// Editing from the preview (docs/site/create.md#editing-from-the-preview): every line of a set-1 fixture's preview names a form
// control, the static build carries no path, and the draft's history undoes and redoes.
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { Window } from 'happy-dom';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { ClassicFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { sectionOfMessage } from '#site/rulesets/dnd-5e-2024/forms/targets.ts';
import { emptyHistory, HISTORY_LIMIT, record, redo, undo } from '#site/lib/create/history.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import { fixtures } from './helpers.ts';

const classicFixtures = fixtures.filter((f) => forms[f.type as keyof typeof forms]?.layout !== 'page');

const lookups = lookupsFrom(JSON.parse(JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024')))));
const templateOf = (type: string) => templateFor((registryJson as unknown as Registry)['dnd-5e-2024']!.types[type]?.template) as StatBlockName;
const dom = (html: string) => {
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document;
};

function render(type: string, id: string, withTarget: boolean) {
  const entry = classicFixtures.find((f) => f.type === type && f.id === id)!.entry;
  const form = forms[type as keyof typeof forms] as ClassicFormModule;
  const target = form.target?.(entry);
  const preview = renderToString(
    h(StatBlockView, {
      template: templateOf(type),
      entry,
      derived: ruleset.derive(type, entry.stats) as Record<string, unknown>,
      refs: { names: new Map(), ruleset: entry.ruleset },
      lookups,
      module: ruleset,
      ...(withTarget && target && { target }),
    }),
  );
  const draft = form.toDraft(entry);
  const controls = renderToString(h(form.Form, { draft, onChange: () => {}, derived: ruleset.derive(type, entry.stats) as Record<string, unknown>, library: [] }));
  return { preview, controls };
}

describe('the preview’s paths', () => {
  for (const { type, id } of classicFixtures) {
    it(`reach a form control from every line of ${id}`, () => {
      const { preview, controls } = render(type, id, true);
      const page = dom(preview);
      const form = dom(controls);
      const paths = new Set([...page.querySelectorAll('[data-field]')].map((node) => node.getAttribute('data-field')!));
      expect(paths.size).toBeGreaterThan(0);
      for (const path of paths) {
        const found = form.querySelector(`[data-target="${path}"]`) ?? form.getElementById(`create-${path.split('.')[0]}`);
        expect(found, `${id}: ${path}`).not.toBeNull();
      }
      // Each line the stat block prints at its top level sits inside a path.
      const top = [...page.querySelectorAll('.statblock > dl dd, .statblock > .flow .rules-text, .statblock > .action-list .action-list__item, .statblock > .ability-strip')];
      if (type === 'creature') expect(top.length, id).toBeGreaterThan(3);
      for (const line of top) expect(line.closest('[data-field]'), `${id}: ${line.className || line.tagName}`).not.toBeNull();
    });
  }

  it('reach Elder Nightlord’s third legendary action', () => {
    const { preview, controls } = render('creature', 'elder-nightlord', true);
    expect(dom(preview).querySelector('[data-field="legendary.2"]')).not.toBeNull();
    expect(dom(controls).querySelector('[data-target="legendary.2"]')).not.toBeNull();
  });

  it('are absent from the static build', () => {
    for (const { type, id } of classicFixtures) expect(render(type, id, false).preview, id).not.toContain('data-field');
  });
});

describe('the problems by section', () => {
  it('follow the path a message opens with', () => {
    expect(sectionOfMessage('creature', 'stats.actions[0].name: must not be empty')).toBe('actions');
    expect(sectionOfMessage('creature', 'stats.legendaryActions.items[1].text: x')).toBe('legendary');
    expect(sectionOfMessage('spell', 'stats.higherLevels: x')).toBe('effect');
    expect(sectionOfMessage('item', 'name: x')).toBe('basics');
    expect(sectionOfMessage('item', 'unrelated')).toBeUndefined();
  });
});

describe('the draft history', () => {
  it('undoes to the previous draft and redoes it', () => {
    let history = record(emptyHistory<string>(), 'a', 0);
    history = record(history, 'b', 10_000);
    const back = undo(history, 'c')!;
    expect(back.value).toBe('b');
    const again = undo(back.history, 'b')!;
    expect(again.value).toBe('a');
    expect(redo(again.history, 'a')!.value).toBe('b');
    expect(undo(emptyHistory<string>(), 'x')).toBeUndefined();
  });

  it('joins edits that follow one another closely, and keeps the last 50 steps', () => {
    let history = record(emptyHistory<number>(), 0, 0);
    history = record(history, 1, 100);
    expect(history.past).toEqual([0]);
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) history = record(history, i, 10_000 * (i + 1));
    expect(history.past).toHaveLength(HISTORY_LIMIT);
  });

  it('drops what could be redone once a new edit is made', () => {
    const history = record(record(emptyHistory<string>(), 'a', 0), 'b', 10_000);
    const back = undo(history, 'c')!;
    expect(record(back.history, 'b', 20_000).future).toEqual([]);
  });
});
