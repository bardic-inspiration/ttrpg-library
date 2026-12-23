// Lens C's census aids (scripts/evaluate-create/controls.ts, census.ts, standards.ts): the controls read from a source file, the match
// of a census row to them, and the counts. Whether the census still covers the forms is the round's to check, not a test's.
import { describe, expect, it } from 'vitest';
import { CENSUS, STANDARDS, type CensusRow } from '#scripts/evaluate-create/census.ts';
import { controlsIn } from '#scripts/evaluate-create/controls.ts';
import { controlTally, coverage, placeKey, tally } from '#scripts/evaluate-create/standards.ts';

const SOURCE = `
export default function DemoSheet({ value }) {
  return (
    <Facts>
      <Scrub label="Speed" path="speed" value={value} step={5} />
      <EditText label={\`Trait \${1} name\`} path="name" prose />
      <Button>Done</Button>
    </Facts>
  );
}
const Extra = () => <Scrub label="Reach" />;
`;
const places = controlsIn('forms/demo-sheet.tsx', SOURCE);
const row = (over: Partial<CensusRow>): CensusRow => ({ kind: 'distance', forms: ['species'], place: 'Speed', control: 'Scrub', presence: 'always', verdict: 'follows', reason: '', at: [], ...over });

describe('the census aids', () => {
  it('reads the controls a source file mounts, with what they say and where', () => {
    expect(places.map(placeKey)).toEqual(['demo-sheet/DemoSheet|Scrub|Speed', 'demo-sheet/DemoSheet|EditText|`Trait ${1} name`', 'demo-sheet/Extra|Scrub|Reach']);
    expect(places[0]).toMatchObject({ line: 5, path: 'speed', props: ['step=5'] });
    expect(places[1]!.props).toEqual(['prose=true']);
  });

  it('names the controls no row covers', () => {
    const rows = [row({ at: ['demo-sheet/DemoSheet|Scrub|Speed'] }), row({ at: ['demo-sheet/Demo'] })];
    const { uncovered, unmatched } = coverage(places, rows);
    // "Demo" is not the whole name of a component, so it covers nothing.
    expect(uncovered).toEqual(['demo-sheet/DemoSheet|EditText|`Trait ${1} name` (line 6)', 'demo-sheet/Extra|Scrub|Reach (line 11)']);
    expect(unmatched).toContain('demo-sheet/Demo');
    expect(unmatched).not.toContain('demo-sheet/DemoSheet|Scrub|Speed');
  });

  it('counts the share that follows, by row, by form, and by control', () => {
    const rows = [row({ forms: ['species', 'feat', 'class'], at: ['demo-sheet/DemoSheet'] }), row({ verdict: 'change', reason: 'why', at: ['demo-sheet/DemoSheet|EditText'] })];
    expect(tally(rows).places).toMatchObject({ places: 2, follows: 1, change: 1, followsPct: 50 });
    expect(tally(rows).formPlaces).toMatchObject({ places: 4, follows: 3, followsPct: 75 });
    // The closer row decides a control two rows name, and one no row names isn't counted.
    expect(controlTally(places, rows)).toMatchObject({ controls: 2, follows: 1, change: 1 });
  });

  it('gives every place off its standard a reason, and every kind a place', () => {
    expect(CENSUS.filter((r) => r.verdict !== 'follows' && r.reason === '').map((r) => r.place)).toEqual([]);
    expect(Object.keys(STANDARDS).filter((kind) => !CENSUS.some((r) => r.kind === kind))).toEqual([]);
  });
});
