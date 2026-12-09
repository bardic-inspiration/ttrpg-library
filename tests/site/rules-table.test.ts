// A rules page's table view (docs/site.md#rules-pages): its columns follow what the members hold.
import { describe, expect, it } from 'vitest';
import type { Primitive } from '../../lib/rules.ts';
import { memberRows, rulesTable } from '../../site/src/lib/rules-table.ts';

const gear = (id: string, name: string, stats: Record<string, unknown>): Primitive => ({ type: 'equipment', id, name, stats: { group: 'adventuring-gear', ...stats } }) as Primitive;

describe('rulesTable', () => {
  it('reads gear as weight, cost, and description columns, with a dash where a value is missing', () => {
    const table = rulesTable([
      { primitive: gear('backpack', 'Backpack', { cost: { amount: 2, unit: 'gp' }, weight: 5, text: 'Holds 30 pounds.' }) },
      { primitive: gear('bell', 'Bell', { cost: { amount: 1, unit: 'gp' }, text: 'Rings.' }) },
    ]);
    expect(table.headers).toEqual(['Name', 'Weight', 'Cost', 'Description']);
    expect(memberRows(table)[0]!.cells.get('Weight')).toBe('5 lb.');
    expect(memberRows(table)[0]!.cells.get('Cost')).toBe('2 GP');
  });

  it('reads vehicles as their statistics, speed through damage threshold', () => {
    const table = rulesTable([
      { primitive: gear('airship', 'Airship', { cost: { amount: 40000, unit: 'gp' }, vehicle: { speedMph: 8, crew: 10, passengers: 20, cargoTons: 1, ac: 13, hp: 300 } }) },
    ]);
    expect(table.headers).toEqual(['Name', 'Speed', 'Crew', 'Passengers', 'Cargo', 'AC', 'HP', 'Cost']);
  });

  it('reads a text-only primitive as a rule column', () => {
    const table = rulesTable([{ primitive: { type: 'mastery-property', id: 'cleave', name: 'Cleave', stats: { text: 'Hit a second creature.' } } as Primitive }]);
    expect(table.headers).toEqual(['Name', 'Rule']);
    expect(memberRows(table)[0]!.cells.get('Rule')).toBe('Hit a second creature.');
  });
});

describe('rulesTable cross-listed rows', () => {
  it('keeps a cross-listed primitive to its name, with no cells', () => {
    const table = rulesTable([
      { primitive: { type: 'glossary', id: 'ac', name: 'AC', stats: { text: 'Armor Class.' } } as Primitive },
      { primitive: { type: 'condition', id: 'blinded', name: 'Blinded', stats: {} } as Primitive, cross: true },
    ]);
    expect(table.headers).toEqual(['Name', 'Rule']);
    expect(memberRows(table)[1]!.cross).toBe(true);
    expect(memberRows(table)[1]!.cells.size).toBe(0);
  });
});

describe('rulesTable variants', () => {
  it('puts an item’s variants in rows under it, so no variant is lost', () => {
    const table = rulesTable([
      { primitive: gear('ammunition', 'Ammunition', { text: 'Needed.', variants: [{ name: 'Arrows', cost: { amount: 1, unit: 'gp' }, weight: 1, amount: 20, storage: 'Quiver' }] }) },
    ]);
    expect(memberRows(table).map((row) => row.variant)).toEqual([undefined, 'Arrows']);
    expect(memberRows(table)[1]!.cells.get('Description')).toBe('20, Quiver');
    expect(memberRows(table)[1]!.cells.get('Cost')).toBe('1 GP');
  });
});

describe('rulesTable delineators', () => {
  it('passes a delineator through between members, and reads columns from the members alone', () => {
    const table = rulesTable([
      { divider: 'Light Armor', key: 'light' },
      { primitive: gear('padded', 'Padded', { cost: { amount: 5, unit: 'gp' }, weight: 8 }) },
      { divider: 'Heavy Armor', key: 'heavy' },
    ]);
    expect(table.headers).toEqual(['Name', 'Weight', 'Cost']);
    expect(table.rows.map((row) => ('divider' in row ? row.divider : row.primitive.name))).toEqual(['Light Armor', 'Padded', 'Heavy Armor']);
  });
});
