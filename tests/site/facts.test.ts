// Facts (docs/site/components.md#component-reference): one source for a trait, wherever it shows. The class
// preview's trait tiles read the same data as the class hero strip, and the spell preview's the
// same lines as the spell sheet.
import { describe, expect, it } from 'vitest';
import { entryNames, loadEntries, refPaths } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { classGlanceData } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { spellLines } from '#site/rulesets/dnd-5e-2024/lib/spell.ts';
import type { ClassStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { createContainer } from '#tests/support/container.ts';

const rules = loadRules();
const all = loadEntries(rules);
const names = entryNames(all, rules);
const paths = refPaths(rules, all);
const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const tiles = (html: string) =>
  [...html.matchAll(/<div class="facts__cell"[^>]*>([\s\S]*?)<\/div>/g)].map((m) => plain(m[1]!));

describe('Facts sources', () => {
  it('shows the class preview traits the class hero strip shows, from classGlanceData', async () => {
    const container = await createContainer();
    const { default: ClassPreview } = await import('#site/rulesets/dnd-5e-2024/previews/ClassPreview.astro');
    const { default: ClassGlanceStrip } = await import('#site/rulesets/dnd-5e-2024/templates/parts/ClassGlanceStrip.astro');
    for (const id of ['wizard', 'bard', 'fighter']) {
      const loaded = all.find(({ entry }) => entry.type === 'class' && entry.id === id)!;
      const glance = classGlanceData(loaded.entry.stats as ClassStats, { names, ruleset: loaded.entry.ruleset, paths });
      const preview = tiles(await container.renderToString(ClassPreview, { props: { loaded, names, paths } }));
      const hero = tiles(await container.renderToString(ClassGlanceStrip, { props: { entry: loaded.entry, names, paths } }));
      const label = (text: string) => (cells: string[]) => cells.find((cell) => cell.startsWith(text));
      for (const text of [glance.primaryAbility.label, glance.savingThrows.label, glance.skills.label]) {
        expect(label(text)(preview), `${id} preview ${text}`).toBeDefined();
        expect(label(text)(hero), `${id} hero ${text}`).toBeDefined();
      }
      expect(label(glance.primaryAbility.label)(preview)).toContain(glance.primaryAbility.text);
      expect(label(glance.primaryAbility.label)(hero)).toContain(glance.primaryAbility.text);
      expect(label(glance.savingThrows.label)(preview)).toContain(glance.savingThrows.badges.join(' · '));
      expect(label(glance.savingThrows.label)(hero)).toContain(glance.savingThrows.badges.join(' '));
      expect(label(glance.skills.label)(preview)).toContain(glance.skills.text);
      expect(label(glance.skills.label)(hero)).toContain(glance.skills.text);
      for (const row of glance.training.rows) {
        expect(preview.some((cell) => cell.startsWith(row.key.replace(/:$/, '')))).toBe(true);
        expect(plain(hero.find((cell) => cell.startsWith(glance.training.label))!)).toContain(plain(row.html));
      }
    }
  });

  it('shows the spell preview traits the spell sheet shows, from spellLines', async () => {
    const container = await createContainer();
    const { default: SpellPreview } = await import('#site/rulesets/dnd-5e-2024/previews/SpellPreview.astro');
    const { default: EntryTemplate } = await import('#site/components/templates/EntryTemplate.astro');
    for (const id of ['fireball', 'light']) {
      const loaded = all.find(({ entry }) => entry.type === 'spell' && entry.id === id)!;
      const lines = spellLines(loaded.entry.stats as SpellStats);
      const preview = tiles(await container.renderToString(SpellPreview, { props: { loaded, names, paths } }));
      const sheet = plain(
        await container.renderToString(EntryTemplate, {
          props: { entry: loaded.entry, derived: loaded.derived, names, paths, mode: 'screen' },
        }),
      );
      expect(preview).toHaveLength(lines.length);
      lines.forEach((line, i) => {
        expect(preview[i]!.startsWith(line.label)).toBe(true);
        expect(sheet).toContain(line.label);
        expect(sheet).toContain(line.value.replace(/\{ref:[^}]*\}/g, '').slice(0, 5));
      });
    }
  });
});
