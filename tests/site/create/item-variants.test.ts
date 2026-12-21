// @vitest-environment happy-dom
// An item's variants on its sheet (docs/site/create.md#the-item-form): each modifier's value follows its variant.
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { checkItem } from '#rulesets/dnd-5e-2024/checks.ts';
import type { ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

const START: ItemStats = {
  category: 'weapon',
  rarity: 'varies',
  rarityVariants: [
    { rarity: 'uncommon', variant: '+1' },
    { rarity: 'rare', variant: '+2' },
  ],
  baseItem: { any: [{ ref: 'equipment/simple-weapons' }] },
  attunement: { required: false },
  effect: 'It hums.',
  modifiers: [{ kind: 'attack-bonus', byVariant: { '+1': 1, '+2': 2 } }],
};

const META = { ruleset: 'dnd-5e-2024', type: 'item', id: 'charm', author: 'tester', meta: { createdAt: '2026-12-21', source: { kind: 'user' as const } } };

async function open(): Promise<{ rename: (index: number, name: string) => Promise<void>; remove: (index: number) => Promise<void>; add: () => Promise<void>; stats: () => ItemStats }> {
  const form = forms.item as PageFormModule;
  let latest: Draft = { name: 'Charm', summary: '', stats: {}, rest: {} };
  latest = form.toDraft({ ...META, name: 'Charm', summary: '', stats: structuredClone(START) });
  function Harness() {
    const [draft, setDraft] = useState(latest);
    latest = draft;
    return h(PageForm, { form, type: 'item', draft, onChange: setDraft, author: 'tester', onAuthorChange: () => {}, problems: [], phone: false, library: [] });
  }
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(Harness, {}), root);
  await flush();
  return {
    stats: () => form.toEntry(latest, META).stats as ItemStats,
    remove: async (index) => {
      const row = root!.querySelector(`[data-control-path="rarityVariants.${index}.variant"]`)!.closest('.page-inline-row')!;
      [...row.querySelectorAll('button')].at(-1)!.click();
      await flush();
    },
    add: async () => {
      [...root!.querySelectorAll<HTMLButtonElement>('[data-control-path="rarityVariants"] button')].at(-1)!.click();
      await flush();
    },
    rename: async (index, name) => {
      const input = root!.querySelector<HTMLInputElement>(`[data-control-path="rarityVariants.${index}.variant"]`)!;
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await flush();
    },
  };
}

/** The value each variant's modifier holds in the entry as saved. */
const byVariant = (stats: ItemStats) => (stats.modifiers![0] as { byVariant: Record<string, number> }).byVariant;

describe('an item’s modifier values as its variants change', () => {
  it('renames the matching value', async () => {
    const page = await open();
    await page.rename(0, 'Lesser');
    expect(byVariant(page.stats())).toEqual({ Lesser: 1, '+2': 2 });
  });

  it('keeps both values while one name is typed through the other, and saves only names the item has', async () => {
    const page = await open();
    for (const name of ['', '+', '+2', '+20']) {
      await page.rename(0, name);
      const names = [name, '+2'];
      for (const key of Object.keys(byVariant(page.stats()))) expect(names).toContain(key);
    }
    expect(byVariant(page.stats())).toEqual({ '+20': 1, '+2': 2 });
  });

  it('drops a removed variant’s value, and starts a new one’s at the last', async () => {
    const page = await open();
    await page.add();
    await page.rename(2, '+3');
    expect(byVariant(page.stats())).toEqual({ '+1': 1, '+2': 2, '+3': 2 });
    await page.remove(0);
    expect(byVariant(page.stats())).toEqual({ '+2': 2, '+3': 2 });
    await page.remove(1);
    expect(page.stats().rarity).toBe('rare');
    expect(page.stats().modifiers).toEqual([{ kind: 'attack-bonus', value: 2 }]);
  });

  it('is a problem while two variants share a name, or a value names none', () => {
    const paths = (stats: ItemStats) => checkItem(stats).map((issue) => issue.path);
    expect(paths(START)).toEqual([]);
    expect(paths({ ...START, rarityVariants: [{ rarity: 'uncommon', variant: '+2' }, { rarity: 'rare', variant: '+2' }] } as ItemStats)).toContain('stats.rarityVariants[1].variant');
    expect(paths({ ...START, modifiers: [{ kind: 'attack-bonus', byVariant: { '+1': 1, '+9': 2 } }] } as ItemStats)).toEqual(['stats.modifiers[0].byVariant']);
  });
});
