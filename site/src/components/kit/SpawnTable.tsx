// A `spawn-table` part's table (docs/site.md#kit-parts): a row each, low to high, with its range on
// the roll when the table has one, its difficulty, and its creature lines. The roll's header is the
// die's icon when it names one.
import { byDifficulty, difficultyName, rangeText, refView, type KitContext } from '../../lib/kit';
import type { Difficulty, SpawnRow } from '../../../../rulesets/dnd-5e-2024/types.ts';
import Die from '../../icons/Die.tsx';
import { dieOf } from '../../icons/die.ts';
import DataTable from '../shared/DataTable.tsx';
import KitRef from './KitRef.tsx';

interface Props {
  roll?: string;
  rows: Partial<Record<Difficulty, SpawnRow>>;
  kit: KitContext;
  /** The difficulty and creatures column heads. */
  difficulty: string;
  creatures: string;
}

export default function SpawnTable({ roll, rows, kit, difficulty, creatures }: Props) {
  const die = roll ? dieOf(roll) : undefined;
  return (
    <DataTable
      layout="static"
      label={[...(roll ? [roll] : []), difficulty, creatures].join(', ')}
      columns={[
        ...(roll ? [{ key: 'roll', label: die ? <Die die={die} label={die.toUpperCase()} /> : roll }] : []),
        { key: 'difficulty', label: difficulty },
        { key: 'creatures', label: creatures },
      ]}
      rows={byDifficulty(rows).map(({ difficulty: level, row }) => ({
        key: level,
        cells: {
          roll: row.range ? rangeText(row.range) : '',
          difficulty: difficultyName(level),
          creatures: (
            <ul class="kit-list">
              {row.creatures.map((creature, i) => (
                <li key={i}>
                  <KitRef view={refView(creature)} kit={kit} />
                </li>
              ))}
            </ul>
          ),
        },
      }))}
    />
  );
}
