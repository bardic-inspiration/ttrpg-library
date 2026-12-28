import { Lexer, type Tokens } from 'marked';
import { splitDirectives } from '#lib/directives/parse.ts';
import { TERRAIN } from '#rulesets/dnd-5e-2024/hex-crawl.ts';

export const axes = ['Terrain', 'Risk', 'Chaos'] as const;
export const paces = ['Slow', 'Normal', 'Fast'] as const;
export type Pace = typeof paces[number];
const tiers = ['Normal', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'] as const;

export { TERRAIN };

const clamp = (total: number) => Math.max(1, Math.min(6, total));

export function movement(pace: Pace, mounted: boolean, exhaustion: number) {
  // Exhaustion forces Slow without its Risk reduction or a mount's speed bonus.
  const risk = exhaustion ? 0 : paces.indexOf(pace) - 1;
  const speed = exhaustion ? 0.5 : 2 ** risk * (mounted ? 2 : 1);
  return { speed, modifiers: [0, risk, exhaustion] };
}

/** Risk as a level on the meter, 1 (Safe) to 6 (Dangerous); a total outside 1–6 reads at the nearest end. */
export const riskLevel = (total: number) => clamp(total);

export type ChaosBand = 'good' | 'none' | 'bad';

/** Chaos as luck: good for 1–2, none for 3–4, bad for 5–6, after clamping to 1–6. */
export function chaosBand(total: number): ChaosBand {
  const level = clamp(total);
  return level <= 2 ? 'good' : level <= 4 ? 'none' : 'bad';
}

export interface DieResult {
  face: number;
  total: number;
  streak: number;
  tier: typeof tiers[number];
  /** Terrain only: the face's relationship, and the map's scenery for it. */
  relationship?: typeof TERRAIN[number];
  scenery?: string;
}

/** Combinations compare raw die faces in the same column; modifiers change only the totals. */
export function resolveHex(faces: number[], modifiers: number[], scenery: readonly string[], previous: DieResult[] = []): DieResult[] {
  return faces.map((face, i) => {
    const last = previous[i];
    const streak = last?.face === face ? last.streak + 1 : 1;
    const total = face + modifiers[i]!;
    const result: DieResult = { face, total, streak, tier: tiers[Math.min(streak, tiers.length) - 1]! };
    if (i === 0) {
      result.relationship = TERRAIN[clamp(total) - 1]!;
      const line = scenery[clamp(total) - 1];
      if (line) result.scenery = line;
    }
    return result;
  });
}

/** One row of the variant's Combinations table: a tier, its odds, its encounter and rewards, and its combat. */
export interface CombinationTier {
  tier: string;
  odds: string;
  encounter: string;
  combat: string;
}

/** The variant's Combinations table (its `combinations` section's `:::preview-list` table), row by row; none when it has no such table. */
export function combinationTiers(rule: { sections: { id: string; text: string }[] } | undefined): CombinationTier[] {
  const text = rule?.sections.find((section) => section.id === 'combinations')?.text ?? '';
  // The directive's fence lines would lex as rows of its table, so only the segments' own text is read.
  const markdown = splitDirectives(text).segments.map((s) => (s.kind === 'directive' ? s.body : s.text)).join('\n\n');
  const table = new Lexer().lex(markdown).find((token): token is Tokens.Table => token.type === 'table');
  return (table?.rows ?? []).map(([tier, odds, encounter, combat]) => ({
    tier: tier?.text ?? '', odds: odds?.text ?? '', encounter: encounter?.text ?? '', combat: combat?.text ?? '',
  }));
}

/** The pace's effect, as the tool reads it out: hexes per watch, the Risk modifier, and exhaustion's Chaos. */
export function paceLine(pace: Pace, mounted: boolean, exhaustion: number): string {
  const { speed, modifiers } = movement(pace, mounted, exhaustion);
  const parts = [speed === 0.5 ? '2 watches per hex' : speed === 1 ? '1 hex per watch' : `${speed} hexes per watch`];
  if (modifiers[1]) parts.push(`Risk ${modifiers[1] > 0 ? '+1' : '−1'}`);
  if (exhaustion > 0) parts.push(`Chaos +${exhaustion}`);
  return parts.join(' · ');
}
