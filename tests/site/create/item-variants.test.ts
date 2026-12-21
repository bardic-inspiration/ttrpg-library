// @vitest-environment happy-dom
// Renaming an item's variant on its sheet (docs/site/create.md#the-item-form): each modifier's value follows the new name.
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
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
  attunement: { required: false },
  effect: 'It hums.',
  modifiers: [{ kind: 'attack-bonus', byVariant: { '+1': 1, '+2': 2 } }],
};

async function open(): Promise<{ rename: (index: number, name: string) => Promise<void>; stats: () => ItemStats }> {
  const form = forms.item as PageFormModule;
  let latest: Draft = { name: 'Charm', summary: '', stats: structuredClone(START), rest: {} };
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
    stats: () => latest.stats as ItemStats,
    rename: async (index, name) => {
      const input = root!.querySelector<HTMLInputElement>(`[data-control-path="rarityVariants.${index}.variant"]`)!;
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await flush();
    },
  };
}

const values = (stats: ItemStats) => (stats.rarityVariants as { variant: string }[]).map((v) => (stats.modifiers![0] as { byVariant: Record<string, number> }).byVariant[v.variant]);

describe('renaming an item variant', () => {
  it('renames the matching modifier key', async () => {
    const page = await open();
    await page.rename(0, 'Lesser');
    expect((page.stats().modifiers![0] as { byVariant: object }).byVariant).toEqual({ Lesser: 1, '+2': 2 });
  });

  it('keeps both values while one name is typed through the other', async () => {
    const page = await open();
    for (const name of ['', '+', '+2', '+20']) await page.rename(0, name);
    expect(values(page.stats())).toEqual([1, 2]);
    expect(Object.keys((page.stats().modifiers![0] as { byVariant: object }).byVariant)).toEqual(['+20', '+2']);
  });
});
