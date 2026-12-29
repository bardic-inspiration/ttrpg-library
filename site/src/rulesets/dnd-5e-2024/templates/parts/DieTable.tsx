import Die from '#site/icons/Die.tsx';
import DataTable from '#site/components/shared/DataTable.tsx';

export default function DieTable({ label, prompts }: { label: string; prompts: string[] }) {
  return (
    <DataTable layout="static" density="compact" zebra rowHeader label={label}
      columns={[{ key: 'die', label: <Die die="d6" label="D6" />, align: 'center' }, { key: 'result', label }]}
      rows={prompts.map((result, i) => ({ key: String(i), header: String(i + 1), cells: { result } }))}
    />
  );
}
