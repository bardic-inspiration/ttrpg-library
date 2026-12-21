// @vitest-environment happy-dom
// Compare on a page form (docs/site/create.md#fork-and-compare): a type with a page template of its own is drawn with its
// components, and what differs is named.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import CompareDialog from '#site/components/create/CompareDialog.tsx';
import EntryWithParts from '#site/components/templates/EntryWithParts.tsx';
import { changesBetween } from '#site/lib/create/changes.ts';
import { assignIds } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { lookupsFrom } from '#site/lib/rules/lookups.ts';
import type { Slot } from '#site/lib/user-library/types.ts';
import { loadComponentsFor, read, RULESET } from './helpers.ts';

const warlock = read('content', RULESET, 'class', 'warlock.json') as Entry;
const original: Slot = { entry: warlock, components: loadComponentsFor(warlock) };
const copy: Slot = assignIds({ ...warlock, id: 'warlock-copy' }, original.components);
const edited: Slot = {
  entry: { ...copy.entry, stats: { ...(copy.entry.stats as object), hitDie: 'd12' } },
  components: copy.components.map((c, i) => (i === 0 ? { ...c, stats: { ...(c.stats as object), text: 'New.' } } : c)),
};

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
});

describe('what differs between two versions', () => {
  it('is nothing for a moved id alone', () => {
    expect(changesBetween(original, copy)).toEqual([]);
  });

  it('names each changed field and component', () => {
    const changes = changesBetween(original, edited);
    expect(changes).toHaveLength(2);
    expect(changes[1]).toBe(original.components[0]!.name);
  });
});

describe('Compare', () => {
  it('draws a class with its features on both sides, and names what differs', async () => {
    root = document.createElement('div');
    document.body.append(root);
    const sides: Record<string, Slot> = { current: edited, 'library:warlock': original };
    const view = ({ entry, components }: Slot) =>
      h(EntryWithParts, { template: 'class-page', entry, components, derived: {}, refs: { names: new Map(), ruleset: RULESET }, lookups: lookupsFrom([]), module: ruleset });
    await act(async () =>
      render(
        h(CompareDialog, {
          open: true,
          onClose: () => {},
          phone: false,
          options: Object.keys(sides).map((value) => ({ value, label: value, group: 'All' })),
          load: async (value) => sides[value],
          render: view,
          changes: changesBetween,
        }),
        root!,
      ),
    );
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    const drawn = [...document.querySelectorAll('.create-compare__side')];
    expect(drawn).toHaveLength(2);
    for (const side of drawn) for (const part of original.components.slice(0, 5)) expect(side.textContent).toContain(part.name);
    expect(document.querySelector('#create-compare [role="status"]')!.textContent).toContain(original.components[0]!.name);
  });
});
