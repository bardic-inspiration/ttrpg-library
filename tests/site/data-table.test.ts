// DataTable's static and ability-strip layouts (docs/site/components.md#component-reference): one head recipe,
// cells by renderer kind, a row header, and the data hooks a page finds a row by.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import DataTable, { narrowColumn } from '#site/components/shared/DataTable.tsx';

const render = (props: Record<string, unknown>) => renderToString(h(DataTable as never, props as never));

describe('static layout', () => {
  const html = render({
    layout: 'static',
    zebra: true,
    rowHeader: true,
    label: 'Level, Feature',
    columns: [
      { key: 'level', label: 'Level' },
      { key: 'feature', label: 'Feature', nowrap: true },
      { key: 'school', label: 'School' },
    ],
    rows: [
      {
        key: '1',
        id: 'row-1',
        attrs: { 'data-rules-row': '' },
        header: '1',
        cells: {
          feature: { kind: 'link', href: '/x/', text: 'Rage' },
          school: { kind: 'school', school: 'evocation', letter: 'E', text: 'Evocation' },
        },
      },
    ],
  });

  it('shares the markdown tables’ box and head, in a labeled scroll region', () => {
    expect(html).toContain('class="md-table data-table"');
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Table: Level, Feature"');
    expect(html).toContain('data-zebra="true"');
    expect(html).toMatch(/<thead><tr><th scope="col">Level<\/th><th scope="col" class="md-table__cell--nowrap">Feature<\/th>/);
  });

  it('makes the first column the row header, and renders each cell by its kind', () => {
    expect(html).toContain('<th scope="row">1</th>');
    expect(html).toContain('<a class="ref-link" href="/x/">Rage</a>');
    expect(html).toContain('class="school-glyph" data-school="evocation"');
  });

  it('can show spell flags beside a link without changing its accessible name', () => {
    const flags = [{ letter: 'R', label: 'Ritual' }];
    const out = render({
      layout: 'static',
      columns: [{ key: 'spell', label: 'Spell' }],
      rows: [
        { key: '1', cells: { spell: { kind: 'link', href: '/a/', text: 'Alarm', flags } } },
        { key: '2', cells: { spell: { kind: 'link', href: '/b/', text: 'Bane', flags: [] } } },
      ],
    });
    expect(out.match(/class="data-table__inline-flags"/g)).toHaveLength(1);
    expect(out).toContain('>Alarm</a><span class="data-table__inline-flags">');
    expect(out).toContain('<span class="visually-hidden">Ritual</span>');
    expect(out).toContain('>Bane</a></td>');
  });

  it('names the table itself when its two parts need distinct captions', () => {
    const out = render({ layout: 'static', caption: 'Travel', columns: [{ key: 'n', label: 'Step' }], rows: [] });
    expect(out).toContain('aria-label="Table: Travel"');
    expect(out).toContain('<table><caption>Travel</caption><thead>');
    expect(html).not.toContain('<caption>');
  });

  it('keeps the row’s id and data hooks', () => {
    expect(html).toContain('<tr id="row-1" data-rules-row>');
  });

  it('renders markup from the markdown renderer as it is', () => {
    const out = render({ layout: 'static', columns: [{ key: 'a', label: 'A' }], rows: [{ key: 'r', cells: { a: { kind: 'html', html: '<em>x</em>' } } }] });
    expect(out).toContain('<td><span><em>x</em></span></td>');
  });
});

describe('ability-strip layout', () => {
  const rows = [
    { ability: 'STR', score: 10, mod: '+0', save: '+0' },
    { ability: 'DEX', score: 14, mod: '+2', save: '+4' },
  ];

  it('is a strip of boxes on screen, marking a proficient save', () => {
    const html = render({ layout: 'ability-strip', rows });
    expect(html).toContain('class="ability-strip"');
    expect(html.match(/class="ability-strip__box"/g)).toHaveLength(2);
    expect(html).toContain('ability-strip__save--proficient');
    expect(html).not.toContain('<table');
  });

  it('keeps the table in print', () => {
    const html = render({ layout: 'ability-strip', rows, mode: 'print' });
    expect(html).toContain('<table class="ability-table">');
    expect(html).not.toContain('ability-strip__box');
  });
});

describe('narrowColumn: the column a narrow list shows beside Name', () => {
  const choices = [
    { path: 'cr', label: 'CR' },
    { path: 'type', label: 'Type' },
    { path: 'source', label: 'Source' },
  ];

  it('shows the sorted column, else the first', () => {
    expect(narrowColumn(choices, 'type')).toBe('type');
    expect(narrowColumn(choices, 'name')).toBe('cr');
  });

  it('skips the current group heading without overriding a manual pick', () => {
    expect(narrowColumn(choices, 'cr', undefined, 'cr')).toBe('type');
    expect(narrowColumn(choices, 'type', undefined, 'type')).toBe('cr');
    expect(narrowColumn(choices, 'cr', { path: 'cr', sort: 'cr' }, 'cr')).toBe('cr');
  });

  it('shows the reader’s pick until the sort moves to another column', () => {
    expect(narrowColumn(choices, 'cr', { path: 'type', sort: 'cr' })).toBe('type');
    expect(narrowColumn(choices, 'source', { path: 'type', sort: 'cr' })).toBe('source');
  });

  it('keeps the pick when the sort moves to a column it can’t show', () => {
    expect(narrowColumn(choices, 'name', { path: 'type', sort: 'cr' })).toBe('type');
  });

  it('shows nothing for a table with no columns', () => {
    expect(narrowColumn([], 'name')).toBeUndefined();
  });
});
