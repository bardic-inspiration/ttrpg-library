import { useId, useState } from 'preact/hooks';
import { Details } from '#site/components/shared/Disclosure.tsx';
import Button from '#site/components/shared/Button.tsx';
import Callout from '#site/components/shared/Callout.tsx';
import { Checkbox, Chip } from '#site/components/shared/Controls.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import { axes, chaosBand, movement, paces, resolveHex, riskLevel, terrainRows, type DieResult, type Pace } from '../../lib/hex-crawl.ts';
import DieTable from './DieTable.tsx';
import './hex-crawl.css';

interface Props {
  areas: { name: string; href: string | undefined; terrain: string[] }[];
}

const luck = { good: 'Good luck', none: 'No luck', bad: 'Bad luck' } as const;

/** A die's reading: Terrain's relationship and scenery, Risk's level, Chaos's luck. */
function reading({ total, relationship, scenery }: DieResult, i: number) {
  if (i === 0) return <>{relationship!.name} · {relationship!.line}{scenery && <> <em>{scenery}</em></>}</>;
  if (i === 1) return <>{riskLevel(total)} of 6 (Safe to Dangerous)</>;
  return <>{luck[chaosBand(total)]}</>;
}

const d6 = () => 1 + Math.floor(Math.random() * 6);

export default function HexCrawl({ areas }: Props) {
  const id = useId();
  const [index, setIndex] = useState(0);
  const [pace, setPace] = useState<Pace>('Normal');
  const [mounted, setMounted] = useState(false);
  const [exhaustion, setExhaustion] = useState(0);
  const [faces, setFaces] = useState([1, 1, 1]);
  const [log, setLog] = useState<{ name: string; dice: DieResult[] }[]>([]);
  const area = areas[index]!;
  const { speed, modifiers } = movement(pace, mounted, exhaustion);
  const current = log.at(-1);
  function enter(rolls: number[]) {
    setFaces(rolls);
    setLog([...log, { name: area.name, dice: resolveHex(rolls, modifiers, area.terrain, current?.dice) }]);
  }
  return (
    <div class="hex-crawl flow">
      <div class="hex-crawl__row" role="group" aria-label="Overland map">
        {areas.map(({ name }, i) => <Chip key={i} tone="type" pressed={i === index} onChange={() => setIndex(i)}>{name}</Chip>)}
      </div>
      <a class="ref-link" href={area.href} target="_blank" rel="noopener">View routes on {area.name} (new tab)</a>
      <DieTable label={`${area.name} terrain`} prompts={terrainRows(area.terrain)} />
      <div class="hex-crawl__row" role="group" aria-label="Travel pace">
        <strong>Pace</strong>
        {exhaustion ? <Chip as="static">Slow</Chip> : paces.map((p) =>
          <Chip key={p} pressed={p === pace} onChange={() => setPace(p)}>{p}</Chip>)}
        <span class="hex-crawl__mount"><Checkbox id={id + '-mount'} checked={mounted && !exhaustion} onChange={setMounted} disabled={!!exhaustion}>Mounted</Checkbox></span>
        <NumberField id={id + '-exhaustion'} label="Exhaustion" min={0} max={5} value={exhaustion} onChange={setExhaustion} />
      </div>
      <p>{speed === 0.5 ? '2 watches per hex' : speed === 1 ? '1 hex per watch' : `${speed} hexes per watch`}
        {modifiers[1] ? (modifiers[1] > 0 ? ' · +1 Risk' : ' · −1 Risk') : ''}
        {exhaustion > 0 && ` · +${exhaustion} Chaos`}
      </p>
      <div class="hex-crawl__row">
        {axes.map((axis, i) => <NumberField key={axis} id={id + axis} label={axis} min={1} max={6} value={faces[i]!}
          onChange={(v) => setFaces(faces.with(i, v))} />)}
      </div>
      <div class="hex-crawl__row">
        <Button variant="primary" onClick={() => enter(faces)}>Use player rolls</Button>
        <Button onClick={() => enter(axes.map(d6))}>Roll 3D6</Button>
        {current && <Button variant="link" onClick={() => setLog(log.slice(0, -1))}>Undo hex</Button>}
        {current && <Button variant="link" onClick={() => setLog([])}>Reset journey</Button>}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {current && <Callout title={`Hex ${log.length} · ${current.name}`}>
          {current.dice.map((die, i) =>
            <p key={i}><strong>{axes[i]} {die.face}{die.face !== die.total && ` → ${die.total}`}{die.streak > 1 && ` · ${die.tier} ×${die.streak}`}</strong> {reading(die, i)}</p>)}
        </Callout>}
      </div>
      {log.length > 1 && <Details summary="Previous hexes">
        <ol>
          {log.slice(0, -1).map(({ name, dice }, i) => (
            <li key={i}>
              <strong>{name}</strong>
              {dice.map((die, j) => <p key={j}>{axes[j]} {die.face} · {reading(die, j)}</p>)}
            </li>
          ))}
        </ol>
      </Details>}
    </div>
  );
}
