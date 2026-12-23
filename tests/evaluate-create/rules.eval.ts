// A test aid for the create forms' /evaluate rounds, lens B (rule coverage), not an npm script: what Rescale does to a creature's
// armor, and how much damage a creature's prose holds that its Balance panel leaves out. It lives under tests/ because it imports
// site code, which scripts/ may not. It merges its numbers into `tests/fixtures/create/rules-round-<ROUND>.json`:
// `npx vitest run --config tests/evaluate-create/vitest.config.ts tests/evaluate-create/rules.eval.ts`.
import { it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { balance, creatureDpr, estimateCr, estimateRarity, estimateSpellLevel } from '#rulesets/dnd-5e-2024/balance.ts';
import { abilityMod, diceAverage } from '#rulesets/dnd-5e-2024/derive.ts';
import { itemHints, spellHints } from '#rulesets/dnd-5e-2024/hints.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats, ItemStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { inLines } from '#scripts/evaluate-create/in-lines.ts';
import { loadLibraryFiles } from '#scripts/evaluate-create/library-breaks.ts';
import { armorClass, armorOfNote, damageInProse, proseOf } from '#scripts/evaluate-create/rule-breaks.ts';
import { rescale } from '#site/lib/create/rescale.ts';
import { levelChips, rarityChips } from '#site/lib/create/suggestions.ts';

const OUT = join(process.cwd(), `tests/fixtures/create/rules-round-${process.env.ROUND ?? '1'}.json`);
const pct = (n: number, d: number): number => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

it('measures the rules the tools and suggestions keep', () => {
  const library = loadLibraryFiles();
  const of = (type: string) => library.entries.filter((e) => e.type === type);
  const creatures = of('creature').map((e) => ({ id: e.id, srd: e.author === 'publisher', s: e.stats as CreatureStats }));
  const crs = balance.creature.map((r) => r.cr);
  const armored = creatures.flatMap((c) => { const note = armorOfNote(c.s.ac.note, library); return note.armor ? [{ ...c, note }] : []; });

  // Rescale each creature whose AC its armor gives, four ratings up: does the armor still give the AC it ends with?
  const agree = armored.filter(({ s, note }) => armorClass(note.armor!, abilityMod(s.abilities.dex), note.shield) === s.ac.value);
  const rescaled = agree.map(({ id, s, note }) => {
    const target = crs[Math.min(crs.length - 1, crs.indexOf(s.cr) + 4)]!;
    const next = rescale(s, target, balance, tables).stats;
    const gives = armorClass(note.armor!, abilityMod(next.abilities.dex), note.shield);
    return { id, from: s.cr, to: target, note: next.ac.note, ac: next.ac.value, gives, agrees: gives === next.ac.value };
  });

  // Damage written as a value in a trait or an "other" action's text, beside the damage per round the panel reads.
  const prose = creatures.flatMap(({ id, srd, s }) => {
    const lists = [...(s.traits ?? []), ...(s.actions ?? []), ...(s.bonusActions ?? []), ...(s.reactions ?? []), ...(s.legendaryActions?.items ?? [])];
    const riders = lists.flatMap((a) => damageInProse(proseOf(a)).map((dice) => ({ in: a.name, dice, average: diceAverage(dice), rider: a.kind !== 'other' })));
    return riders.length > 0 ? [{ id, srd, dpr: creatureDpr(s, tables).dpr, most: Math.max(...riders.map((r) => r.average)), riders }] : [];
  });

  // The chips the forms show today, over the SRD.
  const spells = of('spell').filter((e) => e.author === 'publisher').map((e) => e.stats as SpellStats);
  const items = of('item').filter((e) => e.author === 'publisher').map((e) => e.stats as ItemStats);
  const level = (ref: string) => (library.get(ref)?.stats as SpellStats | undefined)?.level;
  const srdCreatures = creatures.filter((c) => c.srd);
  const flagged = srdCreatures.filter(({ s }) => estimateCr(s, balance, tables).flags.length > 0).length;
  const read = spells.filter((s) => estimateSpellLevel(spellHints(s), balance) !== null);
  const rated = items.filter((s) => !estimateRarity(s, itemHints(s), balance, level).fallback);
  const [spellChips, itemChips] = [spells.filter((s) => levelChips(s.level, spellHints(s), balance).length > 0).length, items.filter((s) => rarityChips(s, itemHints(s), balance, level).length > 0).length];

  const measured = {
    rescale: { creatures: rescaled.length, stillAgree: rescaled.filter((r) => r.agrees).length, examples: rescaled.filter((r) => !r.agrees).slice(0, 8) },
    proseDamage: {
      srd: prose.filter((p) => p.srd).length, homebrew: prose.filter((p) => !p.srd).length,
      overAFifth: prose.filter((p) => p.most > p.dpr / 5).length,
      examples: prose.filter((p) => p.srd).sort((a, b) => b.most / (b.dpr || 1) - a.most / (a.dpr || 1)).slice(0, 8).map((p) => ({ id: p.id, damagePerRound: p.dpr, inProse: p.riders.map((r) => `${r.in} ${r.dice}`).join(', ') })),
    },
    chipsOnSrd: {
      creature: { entries: srdCreatures.length, chips: flagged, pct: pct(flagged, srdCreatures.length) },
      spell: { entries: spells.length, read: read.length, chips: spellChips, pct: pct(spellChips, spells.length) },
      item: { entries: items.length, read: rated.length, chips: itemChips, pct: pct(itemChips, items.length) },
    },
  };
  const file = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, unknown>) : {};
  writeFileSync(OUT, inLines({ ...file, tools: measured }));
  console.log(JSON.stringify(measured, null, 1));
}, 60_000);
