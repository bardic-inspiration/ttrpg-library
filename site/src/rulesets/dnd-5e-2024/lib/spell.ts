// Text for the dnd-5e-2024 spell card (docs/rulesets/dnd-5e-2024.md#spells, docs/site/templates.md#templates), worded
// through the phrase book (docs/site.md#wording). Spells have no derived values; every number here
// is authored and only formatted. Optional fields display by presence alone (docs/content-model.md#situational-fields).

import { present, whenPresent } from '#site/lib/entries/display.ts';
import { concat, countOf, joinWith, link, markdown, name, pluralOf, say, sayText, text, toMarkdown, type Phrase } from './wording.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';

/**
 * "Level 1 Evocation (Sorcerer, Wizard)", or "Evocation Cantrip (…)" at level 0, as markdown with
 * each class linked.
 */
export function levelLine(s: SpellStats): string {
  const school = name('school', s.school);
  const head = s.level === 0 ? say('spell.cantrip', { school }) : say('spell.leveled', { level: String(s.level), school });
  return toMarkdown(concat(head, ' (', joinWith(s.classes.map((c) => link(c.ref)), ', '), ')'));
}

/** Short casting time without trigger or Ritual suffix ("Action", "Bonus Action", "10 minutes"). */
export function castingTimeBase(castingTime: SpellStats['castingTime']): string {
  const { amount, unit } = castingTime;
  const word = name('castingUnit', unit);
  const isAction = ['action', 'bonus-action', 'reaction'].includes(unit);
  return isAction ? (amount === 1 ? word : `${amount} ${pluralOf(word)}`) : countOf(amount, word);
}

/**
 * "Action", "Reaction, which you take when …", "10 minutes", with " or Ritual" when `ritual` is
 * true. Markdown, since `trigger` is a `Text` field.
 */
export function castingTimeLine(s: SpellStats): string {
  const { trigger, note } = s.castingTime;
  let line: Phrase = text(castingTimeBase(s.castingTime));
  // A casting time the fields can't express, as printed (docs/content-model.md#srd-and-custom-entries, docs/rulesets/dnd-5e-2024.md#spells).
  if (present(note)) line = concat(line, ' ', note);
  if (present(trigger)) line = say('spell.trigger', { time: line, trigger: markdown(trigger) });
  return toMarkdown(s.ritual ? say('spell.ritual', { time: line }) : line);
}

/** Formats a spell's range ("60 feet", "1 mile", "Self (15-foot Cone)"). */
export function formatRange(range: SpellStats['range']): string {
  const { kind, feet, miles, area } = range;
  const distance = whenPresent(miles, (n) => countOf(n, 'mile')) ?? `${feet} feet`;
  const base = kind === 'distance' ? distance : name('rangeKind', kind);
  return whenPresent(area, (a) => {
    const slots = { range: base, size: String(a.size), shape: name('areaShape', a.shape) };
    return (
      whenPresent(a.width, (width) => sayText('spell.areaWide', { ...slots, width: countOf(width, 'foot') })) ??
      whenPresent(a.height, (height) => sayText('spell.areaHigh', { ...slots, height: countOf(height, 'foot') })) ??
      sayText('spell.area', slots)
    );
  }) ?? base;
}

/** "60 feet", "1 mile", "Self (15-foot Cone)". */
export const rangeLine = (s: SpellStats): string => formatRange(s.range);

/** "V, S, M (a sliver of ice)". The material reads as printed; `costGp` and `consumed` are data only (docs/rulesets/dnd-5e-2024.md#spells). */
export function componentsLine(s: SpellStats): string {
  const { v, s: somatic, m } = s.components;
  const parts = [v && 'V', somatic && 'S'].filter((p): p is string => Boolean(p));
  const material = whenPresent(m, (mat) => `M (${mat.text})`);
  if (material) parts.push(material);
  return parts.join(', ') || sayText('spell.noComponents');
}

/** "Instantaneous", "1 hour", "Up to 8 hours", "Concentration, up to 1 minute". */
export function durationLine(s: SpellStats): string {
  const { kind, amount, unit, concentration, upTo } = s.duration;
  if (kind !== 'timed') return name('durationKind', kind);
  const span = countOf(amount ?? 0, name('durationUnit', unit ?? ''));
  if (concentration) return sayText('spell.concentration', { span });
  return present(upTo) ? sayText('spell.upTo', { span }) : span;
}

/** The four casting properties, as the spell card and the spell preview show them. */
export function spellLines(s: SpellStats): PropertyLine[] {
  return [
    { label: 'Casting Time', value: castingTimeLine(s), markdown: true },
    { label: 'Range', value: rangeLine(s) },
    { label: 'Components', value: componentsLine(s) },
    { label: 'Duration', value: durationLine(s) },
  ];
}

/** Callout title for a spell's higher-level slot scaling. */
export const higherLevelsLabel = (): string => sayText('spell.higherLevels');

/** Callout title for a cantrip's level scaling. */
export const cantripUpgradeLabel = (): string => sayText('spell.cantripUpgrade');

/** "Level 3 Evocation · Concentration · Ritual", or "Evocation Cantrip". */
export function previewMetaLine(s: SpellStats): string {
  const school = name('school', s.school);
  const base = s.level === 0 ? sayText('spell.cantrip', { school }) : sayText('spell.leveled', { level: String(s.level), school });
  const parts = [base];
  if (s.duration.concentration) parts.push(sayText('spell.concentrationTag'));
  if (s.ritual) parts.push(sayText('spell.ritualTag'));
  return parts.join(' · ');
}
