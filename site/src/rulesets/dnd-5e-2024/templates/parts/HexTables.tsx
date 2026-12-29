// The 3D6 Hex Crawl's reference tables, on screen beside the tool and in print: a map's Terrain table
// (each face's relationship and spatial line, then the map's scenery) and the variant's combinations.
import Die from '#site/icons/Die.tsx';
import DataTable from '#site/components/shared/DataTable.tsx';
import { TERRAIN, type CombinationTier } from '../../lib/hex-crawl.ts';

const REPEATS = ['—', '×2', '×3', '×4', '×5'];

/** A map's Terrain table; `current` marks the face the last hex rolled. */
export function TerrainTable({ label, scenery, current }: { label: string; scenery: readonly string[]; current?: number }) {
  return (
    <DataTable layout="static" density="compact" zebra rowHeader label={label} caption={label}
      columns={[{ key: 'die', label: <Die die="d6" label="D6" />, align: 'center' }, { key: 'relationship', label: 'Relationship' }, { key: 'scenery', label: 'Scenery' }]}
      rows={TERRAIN.map(({ name, line }, i) => ({
        key: String(i),
        header: String(i + 1),
        ...(current === i + 1 && { class: 'hex-crawl__current', attrs: { 'aria-current': 'true' } }),
        cells: { relationship: <><strong>{name}</strong> {line}</>, scenery: scenery[i] ? <em>{scenery[i]}</em> : '' },
      }))}
    />
  );
}

/** The variant's combinations: how many repeats, the tier, and its combat. */
export function CombinationTable({ tiers }: { tiers: CombinationTier[] }) {
  return (
    <DataTable layout="static" density="compact" zebra label="Combinations" caption="Combinations"
      columns={[{ key: 'repeat', label: 'Repeat', align: 'center' }, { key: 'tier', label: 'Tier' }, { key: 'combat', label: 'Combat' }]}
      rows={tiers.map((tier, i) => ({ key: tier.tier, cells: { repeat: REPEATS[i] ?? '', tier: tier.tier, combat: tier.combat } }))}
    />
  );
}
