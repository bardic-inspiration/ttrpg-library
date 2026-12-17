export const axes = ['Terrain', 'Risk', 'Chaos'] as const;
export const paces = ['Slow', 'Normal', 'Fast'] as const;
export type Pace = typeof paces[number];
const tiers = ['Normal', 'Uncommon', 'Rare', 'Very Rare', 'Legendary'] as const;

export function movement(pace: Pace, mounted: boolean, exhaustion: number) {
  // Exhaustion forces Slow without its Risk reduction or a mount's speed bonus.
  const risk = exhaustion ? 0 : paces.indexOf(pace) - 1;
  const speed = exhaustion ? 0.5 : 2 ** risk * (mounted ? 2 : 1);
  return { speed, modifiers: [0, risk, exhaustion] };
}

export interface DieResult {
  face: number;
  total: number;
  prompt: string;
  streak: number;
  tier: typeof tiers[number];
}

/** Combinations compare die faces in the same column. Only the prompt lookup saturates at either end. */
export function resolveHex(faces: number[], modifiers: number[], tables: string[][], previous: DieResult[] = []): DieResult[] {
  return faces.map((face, i) => {
    const last = previous[i];
    const streak = last?.face === face ? last.streak + 1 : 1;
    const total = face + modifiers[i]!;
    return { face, total, prompt: tables[i]![Math.max(1, Math.min(6, total)) - 1]!, streak, tier: tiers[Math.min(streak, tiers.length) - 1]! };
  });
}
