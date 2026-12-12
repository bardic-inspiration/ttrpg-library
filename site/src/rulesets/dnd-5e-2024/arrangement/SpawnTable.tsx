// A `spawn-table` part's table (docs/site/templates.md#parts): a row each, low to high, with its range on
// the roll when the table has one, its difficulty, and its creature lines. The roll's header is the
// die's icon when it names one.
import { byDifficulty, difficultyName, rangeText, refView, type ArrangementContext } from '../lib/arrangement.ts';
import type { Difficulty, SpawnRow } from '#rulesets/dnd-5e-2024/types.ts';
import Die from '#site/icons/Die.tsx';
import { dieOf } from '#site/icons/die.ts';
import DataTable from '#site/components/shared/DataTable.tsx';
import PartRefs from './PartRefs.tsx';

interface Props {
  roll?: string;
  rows: Partial<Record<Difficulty, SpawnRow>>;
  context: ArrangementContext;
  /** The difficulty and creatures column heads. */
  difficulty: string;
  creatures: string;
}

export default function SpawnTable({ roll, rows, context, difficulty, creatures }: Props) {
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
            <PartRefs views={row.creatures.map(refView)} context={context} />
          ),
        },
      }))}
    />
  );
}
