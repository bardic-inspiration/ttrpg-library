// @vitest-environment happy-dom
// Interactive ClassProgression island (docs/site/detail.md#detail-page): slider navigation across levels 1–20,
// full/half/pact/non-caster stats, empty levels, later subclass levels, deduplicated earlier features,
// fallback table hiding/print-restore toggling, and lean PreviewEntry fragments.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { anchorId } from '#lib/rules.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import type { ClassFeatureStats, ClassStats, DerivedClass, LinkedClass } from '#rulesets/dnd-5e-2024/types.ts';
import ClassProgression from '#site/rulesets/dnd-5e-2024/templates/parts/ClassProgression.tsx';
import { markerPosition } from '#site/components/shared/Slider.tsx';
import { classProgressionData, initSubclassCards, type ClassProgressionData } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { entryNames, loadLibrary, refPaths, type Entry } from '#site/lib/data/library.ts';
import { rulesData } from '#site/lib/rules/data.ts';

const ROOT = join(import.meta.dirname, '../..');
const CONTENT = join(ROOT, 'content/dnd-5e-2024');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const dirJson = async (path: string) =>
  Promise.all((await readdir(path)).filter((f) => f.endsWith('.json')).sort().map((f) => readJson(join(path, f)) as Promise<Entry>));

const files: Record<string, unknown> = {};
const rulesDir = join(ROOT, 'rulesets/dnd-5e-2024/rules');
for (const file of (await readdir(rulesDir, { recursive: true })).filter((f) => f.endsWith('.json'))) {
  files[file] = await readJson(join(rulesDir, file));
}
const rules = rulesData(definition, files);
const entries = (await Promise.all(['class', 'class-feature', 'class-option', 'subclass', 'spell', 'feat'].map((t) => dirJson(join(CONTENT, t))))).flat();
const all = loadLibrary(entries, [rules]);
const names = entryNames(all, [rules]);
const paths = refPaths([rules], all);

function progressionProps(id: string): ClassProgressionData {
  const loaded = all.find(({ entry }) => entry.type === 'class' && entry.id === id)!;
  const s = loaded.entry.stats as ClassStats;
  const d = loaded.derived as unknown as DerivedClass & LinkedClass;
  const byKey = new Map((loaded.components ?? []).map(({ entry: c }) => [`${c.type}/${c.id}`, c]));
  const featuresByRef = new Map(
    s.features.flatMap(({ ref }) => {
      const f = byKey.get(ref);
      return f ? [[ref, { id: anchorId(ref), name: f.name, text: (f.stats as ClassFeatureStats).text }]] : [];
    }),
  );
  return classProgressionData(
    loaded.entry.id,
    loaded.entry.name,
    d,
    featuresByRef,
    { names, ruleset: loaded.entry.ruleset, paths },
    (d.subclasses?.length ?? 0) > 0 ? '#section-subclasses' : undefined,
  );
}

describe('ClassProgression island', () => {
  let section: HTMLElement | null = null;
  let mountEl: HTMLElement | null = null;

  afterEach(() => {
    if (mountEl) {
      const el = mountEl;
      act(() => render(null, el));
      mountEl = null;
    }
    if (section) {
      section.remove();
      section = null;
    }
  });

  function mount(props: ClassProgressionData, initialLevel = 1) {
    section = document.createElement('section');
    section.className = 'class-card class-progression';
    const fallback = document.createElement('div');
    fallback.setAttribute('data-progression-fallback', '');
    fallback.textContent = '1-20 fallback table';
    mountEl = document.createElement('div');
    section.append(fallback, mountEl);
    document.body.appendChild(section);

    act(() => {
      render(h(ClassProgression, { ...props, initialLevel }), mountEl!);
    });
    return { section, fallback, mountEl };
  }

  function setSlider(root: HTMLElement, level: number) {
    const input = root.querySelector<HTMLInputElement>('input[type="range"]')!;
    input.value = String(level);
    act(() => {
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('renders an empty mount shell during SSR before hydration so fallback stays visible without JS', () => {
    const html = renderToString(h(ClassProgression, progressionProps('wizard')));
    expect(html).toBe('<div class="class-progression__mount"></div>');
  });

  it('marks no level above the track by default, as on a class page', () => {
    const { mountEl: root } = mount(progressionProps('wizard'));
    expect(root.querySelector('.slider__markers')).toBeNull();
    expect(root.querySelector('button')).toBeNull();
  });

  it('marks each given level above the track with its label, at the thumb’s position for that level, out of the tick row', () => {
    section = document.createElement('section');
    section.className = 'class-progression';
    mountEl = document.createElement('div');
    section.append(mountEl);
    document.body.appendChild(section);
    act(() => {
      render(h(ClassProgression, { ...progressionProps('paladin'), initialLevel: 6, markers: [{ level: 6, label: 'Seren' }] }), mountEl!);
    });
    const markers = [...mountEl.querySelectorAll<HTMLElement>('.slider__marker')];
    expect(markers.map((m) => [m.dataset.value, m.textContent])).toEqual([['6', 'Seren']]);
    expect(markers[0]!.closest('.slider__ticks')).toBeNull();
    expect(markers[0]!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(markerPosition(6, 1, 20)).toBe(`calc(var(--slider-thumb-size) / 2 + ${5 / 19} * (100% - var(--slider-thumb-size)))`);
    expect(markerPosition(1, 1, 20)).toBe('calc(var(--slider-thumb-size) / 2 + 0 * (100% - var(--slider-thumb-size)))');
    expect(markerPosition(20, 1, 20)).toBe('calc(var(--slider-thumb-size) / 2 + 1 * (100% - var(--slider-thumb-size)))');
    const range = mountEl.querySelector<HTMLInputElement>('input[type="range"]')!;
    expect(range.value).toBe('6');
    setSlider(mountEl, 14);
    const back = mountEl.querySelector('button')!;
    expect(back.textContent).toContain('Seren');
    expect(back.textContent).toContain('Level 6');
    expect(back.closest('[aria-hidden="true"]')).toBeNull();
    back.focus();
    act(() => { back.click(); });
    expect(range.value).toBe('6');
    expect(range.getAttribute('aria-valuetext')).toBe('Level 6');
    expect(mountEl.querySelector('[aria-live]')?.textContent).toContain('Level 6');
    expect(document.activeElement).toBe(back);
  });

  it('hides the fallback on mount, restores it on beforeprint, re-hides on afterprint, and restores on unmount', () => {
    const { fallback } = mount(progressionProps('wizard'));
    expect(fallback.hidden).toBe(true);

    act(() => {
      window.dispatchEvent(new Event('beforeprint'));
    });
    expect(fallback.hidden).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
    expect(fallback.hidden).toBe(true);

    act(() => {
      render(null, mountEl!);
    });
    mountEl = null;
    expect(fallback.hidden).toBe(false);
  });

  it('updates Wizard level via Slider: full caster stats, pre-rendered links, subclass levels, empty levels, and deduplicated Earlier links', () => {
    const { mountEl: root } = mount(progressionProps('wizard'));
    const input = root.querySelector<HTMLInputElement>('input[type="range"]')!;
    const ticks = [...root.querySelectorAll('.slider__ticks span')].map((s) => s.textContent);
    expect(input.min).toBe('1');
    expect(input.max).toBe('20');
    expect(ticks).toEqual(['1', '5', '10', '15', '20']);

    const panel = root.querySelector('[aria-live="polite"]')!;
    expect(panel.textContent).toContain('Level 1');
    expect(panel.textContent).toContain('PB +2');
    expect(panel.textContent).toContain('Cantrips 3');
    expect(panel.textContent).toContain('Prepared spells 4');
    expect(panel.textContent).toContain('Spell slots 1st 2');
    expect(panel.innerHTML).toContain('href="#class-feature-wizard-spellcasting"');
    expect(panel.innerHTML).toContain('href="/dnd-5e-2024/rules/glossary/#glossary-short-rest"');
    expect(panel.querySelector('.class-progression__earlier')).toBeNull();

    // Level 6: later subclass level shows Subclass feature, not empty note.
    setSlider(root, 6);
    expect(panel.textContent).toContain('Level 6');
    expect(panel.textContent).toContain('Subclass feature');
    expect(panel.textContent).not.toContain('No new features at this level.');

    // Level 7: empty level shows empty-level note.
    setSlider(root, 7);
    expect(panel.textContent).toContain('No new features at this level.');

    // Level 9: empty level, Earlier lists Ability Score Improvement once despite levels 4 and 8.
    setSlider(root, 9);
    expect(panel.textContent).toContain('No new features at this level.');
    const earlierLinks = [...panel.querySelectorAll('.class-progression__earlier a')].map((a) => a.textContent);
    expect(earlierLinks.filter((name) => name === 'Ability Score Improvement')).toHaveLength(1);
    expect(earlierLinks).toEqual([
      'Spellcasting',
      'Ritual Adept',
      'Arcane Recovery',
      'Scholar',
      'Wizard Subclass',
      'Ability Score Improvement',
      'Memorize Spell',
    ]);
  });

  it('deduplicates noted repeated features like Action Surge on Fighter and Mystic Arcanum on Warlock', () => {
    const { mountEl: fighterRoot } = mount(progressionProps('fighter'), 18);
    const fighterEarlier = [...fighterRoot.querySelectorAll('.class-progression__earlier a')].map((a) => a.textContent);
    expect(fighterEarlier.filter((name) => name === 'Action Surge')).toHaveLength(1);

    act(() => render(null, fighterRoot));
    mountEl = null;
    section?.remove();
    section = null;

    const { mountEl: warlockRoot } = mount(progressionProps('warlock'), 18);
    const warlockPanel = warlockRoot.querySelector('[aria-live="polite"]')!;
    expect(warlockPanel.textContent).toContain('Pact slots 4 (level 5)');
    expect(warlockPanel.textContent).not.toContain('Spell slots');
    const warlockEarlier = [...warlockRoot.querySelectorAll('.class-progression__earlier a')].map((a) => a.textContent);
    expect(warlockEarlier.filter((name) => name === 'Mystic Arcanum')).toHaveLength(1);
  });

  it('handles half casters (Paladin: no cantrips) and non-casters (Barbarian: custom columns, no spellcasting)', () => {
    const { mountEl: paladinRoot } = mount(progressionProps('paladin'), 5);
    const paladinPanel = paladinRoot.querySelector('[aria-live="polite"]')!;
    expect(paladinPanel.textContent).toContain('Prepared spells 6');
    expect(paladinPanel.textContent).toContain('Spell slots 1st 4 · 2nd 2');
    expect(paladinPanel.textContent).not.toContain('Cantrips');

    act(() => render(null, paladinRoot));
    mountEl = null;
    section?.remove();
    section = null;

    const { mountEl: barbRoot } = mount(progressionProps('barbarian'), 3);
    const barbPanel = barbRoot.querySelector('[aria-live="polite"]')!;
    expect(barbPanel.textContent).toContain('PB +2');
    expect(barbPanel.textContent).toContain('Rages 3');
    expect(barbPanel.textContent).toContain('Rage Damage +2');
    expect(barbPanel.textContent).toContain('Weapon Mastery 2');
    expect(barbPanel.textContent).not.toContain('Cantrips');
    expect(barbPanel.textContent).not.toContain('Prepared spells');
    expect(barbPanel.textContent).not.toContain('Spell slots');
    expect(barbPanel.textContent).not.toContain('Pact slots');
  });

  it('overlays selected subclass features on ClassProgression at level 3 and later subclass levels when a Subclasses card is toggled, and restores when toggled off', () => {
    const props = progressionProps('wizard');
    const { mountEl: root } = mount(props, 3);

    const picker = document.createElement('section');
    picker.id = 'section-subclasses';
    picker.setAttribute('data-subclass-picker', '');
    picker.innerHTML = (props.subclasses ?? [])
      .map(
        (sub) => `
      <article class="subclass-card" data-subclass-id="${sub.id}" data-selected="false">
        <button type="button" aria-pressed="false" data-subclass-toggle="${sub.id}" data-class-id="wizard" data-label-on="On timeline" data-label-off="Show on timeline">Show on timeline</button>
      </article>
    `,
      )
      .join('');
    document.body.appendChild(picker);

    try {
      initSubclassCards(picker);

      const evokerCard = picker.querySelector<HTMLElement>('[data-subclass-id="evoker"]')!;
      const evokerBtn = picker.querySelector<HTMLButtonElement>('[data-subclass-toggle="evoker"]')!;
      const chroniclerCard = picker.querySelector<HTMLElement>('[data-subclass-id="chronicler"]')!;
      const chroniclerBtn = picker.querySelector<HTMLButtonElement>('[data-subclass-toggle="chronicler"]')!;
      const panel = root.querySelector('[aria-live="polite"]')!;

      // Before selecting: level 3 shows Wizard Subclass only.
      expect(panel.textContent).toContain('Wizard Subclass');
      expect(panel.textContent).not.toContain('Evocation Savant');

      // Click Evoker toggle: card highlights, level 3 shows Wizard Subclass alongside Evoker features.
      act(() => {
        evokerBtn.click();
      });
      expect(evokerBtn.getAttribute('aria-pressed')).toBe('true');
      expect(evokerBtn.textContent).toBe('On timeline');
      expect(evokerCard.dataset.selected).toBe('true');
      expect(panel.textContent).toContain('Wizard Subclass');
      expect(panel.textContent).toContain('Evoker');
      expect(panel.textContent).toContain('Evocation Savant');
      expect(panel.textContent).toContain('Potent Cantrip');
      expect(panel.innerHTML).toContain('href="/dnd-5e-2024/subclass/evoker/#class-feature-evoker-evocation-savant"');

      // Level 6: Evoker's Sculpt Spells replaces generic "Subclass feature", and Earlier includes level-3 Evoker features.
      setSlider(root, 6);
      expect(panel.textContent).toContain('Sculpt Spells');
      expect(panel.textContent).not.toContain('Subclass feature');
      const earlierAt6 = [...panel.querySelectorAll('.class-progression__earlier a')].map((a) => a.textContent);
      expect(earlierAt6).toContain('Wizard Subclass');
      expect(earlierAt6).toContain('Evocation Savant');
      expect(earlierAt6).toContain('Potent Cantrip');

      // Switch to Chronicler: Evoker deselects, panel updates to Chronicler level 6 feature.
      act(() => {
        chroniclerBtn.click();
      });
      expect(evokerBtn.getAttribute('aria-pressed')).toBe('false');
      expect(evokerBtn.textContent).toBe('Show on timeline');
      expect(evokerCard.dataset.selected).toBe('false');
      expect(chroniclerBtn.getAttribute('aria-pressed')).toBe('true');
      expect(chroniclerCard.dataset.selected).toBe('true');
      expect(panel.textContent).toContain('Chronicler');
      expect(panel.textContent).not.toContain('Sculpt Spells');

      // Toggle Chronicler off: generic "Subclass feature" returns at level 6 and subclass features clear from Earlier.
      act(() => {
        chroniclerBtn.click();
      });
      expect(chroniclerBtn.getAttribute('aria-pressed')).toBe('false');
      expect(chroniclerBtn.textContent).toBe('Show on timeline');
      expect(chroniclerCard.dataset.selected).toBe('false');
      expect(panel.textContent).toContain('Subclass feature');
      expect(panel.textContent).not.toContain('Chronicler');
      const earlierAfterOff = [...panel.querySelectorAll('.class-progression__earlier a')].map((a) => a.textContent);
      expect(earlierAfterOff).not.toContain('Evocation Savant');
    } finally {
      picker.remove();
    }
  });
});
