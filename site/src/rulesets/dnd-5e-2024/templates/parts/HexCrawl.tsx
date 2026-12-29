// The campaign's 3D6 Hex Crawl tab (docs/site/templates.md "campaign-page"): a setup panel (map, pace,
// exhaustion), three dice to set or roll, the hex card (Terrain as a spatial relationship with the map's
// scenery, Risk on a meter, Chaos as luck, and any combination), the journey, and a reference column
// with the map, its Terrain table, the combinations and the campaign's travel notes. A chapter's
// travel button picks a map through a `campaign:travel` event.
import { useEffect, useId, useState } from 'preact/hooks';
import { Details } from '#site/components/shared/Disclosure.tsx';
import Button from '#site/components/shared/Button.tsx';
import { Segmented, Toggle } from '#site/components/shared/Controls.tsx';
import Combobox from '#site/components/shared/Combobox.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import {
  TERRAIN, axes, chaosBand, movement, paceLine, paces, resolveHex, riskLevel, type ChaosBand, type CombinationTier, type DieResult, type Pace,
} from '../../lib/hex-crawl.ts';
import { CombinationTable, TerrainTable } from './HexTables.tsx';
import './hex-crawl.css';

export interface HexMap {
  ref: string;
  name: string;
  href?: string;
  /** The map's diagram, as markup, with its route distances. */
  diagram: string;
  /** Its scenery for each Terrain relationship, by face. */
  scenery: string[];
}

export interface HexCrawlProps {
  maps: HexMap[];
  /** The campaign's travel notes, rendered. */
  guide: string;
  tiers: CombinationTier[];
}

interface Hex {
  map: number;
  dice: DieResult[];
  /** The pace it was entered at, as read out. */
  pace: string;
}

const d6 = () => 1 + Math.floor(Math.random() * 6);
const wrap = (face: number) => ((face + 5) % 6) + 1;
const BANDS: { band: ChaosBand; label: string }[] = [
  { band: 'good', label: 'Good luck' },
  { band: 'none', label: 'No luck' },
  { band: 'bad', label: 'Bad luck' },
];

/** A die's face, and its total when a modifier changes it ("5 → 4"). */
const score = ({ face, total }: DieResult) => (face === total ? String(total) : `${face} → ${total}`);

export default function HexCrawl({ maps, guide, tiers }: HexCrawlProps) {
  const id = useId();
  const [index, setIndex] = useState(0);
  const [pace, setPace] = useState<Pace>('Normal');
  const [mounted, setMounted] = useState(false);
  const [exhaustion, setExhaustion] = useState(0);
  const [faces, setFaces] = useState([1, 1, 1]);
  const [log, setLog] = useState<Hex[]>([]);
  const [shown, setShown] = useState<number | undefined>();
  const map = maps[index]!;
  const { modifiers } = movement(pace, mounted, exhaustion);
  const at = shown ?? log.length - 1;
  const hex = log[at];
  const currentPace = paceLine(pace, mounted, exhaustion);

  useEffect(() => {
    const pick = (event: Event) => {
      const found = maps.findIndex((m) => m.ref === (event as CustomEvent<{ map: string }>).detail?.map);
      if (found >= 0) setIndex(found);
    };
    document.addEventListener('campaign:travel', pick);
    return () => document.removeEventListener('campaign:travel', pick);
  }, [maps]);

  function enter(rolls: number[]) {
    setFaces(rolls);
    setLog([...log, { map: index, dice: resolveHex(rolls, modifiers, map.scenery, log.at(-1)?.dice), pace: currentPace }]);
    setShown(undefined);
  }
  const step = (i: number, by: number) => setFaces(faces.with(i, wrap(faces[i]! + by)));

  return (
    <div class="hex-crawl">
      <div class="hex-crawl__main flow">
        <div class="hex-crawl__setup">
          <div class="hex-crawl__field hex-crawl__field--map">
            <label class="label" for={`${id}-map`}>Map</label>
            <Combobox
              attrs={{ id: `${id}-map` }}
              label="Map"
              options={maps.map((m) => ({ value: m.ref, label: m.name }))}
              value={map.ref}
              onPick={(ref) => {
                const next = maps.findIndex((m) => m.ref === ref);
                if (next >= 0) setIndex(next);
              }}
            />
          </div>
          <div class="hex-crawl__field">
            <span class="label">Pace</span>
            <div class="hex-crawl__pace">
              <Segmented label="Pace" options={paces.map((p) => ({ value: p, children: p }))} value={exhaustion ? 'Slow' : pace} {...(!exhaustion && { onChange: setPace })} />
              <Toggle checked={mounted && !exhaustion} {...(!exhaustion && { onChange: setMounted })}>Mounted</Toggle>
            </div>
          </div>
          <div class="hex-crawl__field">
            <NumberField id={`${id}-exhaustion`} label="Exhaustion" min={0} max={5} value={exhaustion} onChange={setExhaustion} />
          </div>
        </div>

        <div class="hex-crawl__roll">
          <div class="hex-crawl__dice">
            {axes.map((axis, i) => (
              <Button
                key={axis}
                variant="ghost"
                class="hex-crawl__die"
                aria-label={`${axis} die, ${faces[i]}`}
                onClick={(event) => step(i, event.shiftKey ? -1 : 1)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                  event.preventDefault();
                  step(i, event.key === 'ArrowUp' ? 1 : -1);
                }}
              >
                <span class="hex-crawl__die-axis" aria-hidden="true">{axis}</span>
                <span class="hex-crawl__die-face" aria-hidden="true">{faces[i]}</span>
              </Button>
            ))}
            <div class="hex-crawl__actions">
              <Button variant="primary" onClick={() => enter(faces)}>Enter hex</Button>
              <Button onClick={() => enter(axes.map(d6))}>Roll</Button>
            </div>
          </div>
          <p class="hex-crawl__pace-line">{currentPace}</p>
        </div>

        <div aria-live="polite" aria-atomic="true">
          {hex && <HexCard number={at + 1} hex={hex} currentPace={currentPace} maps={maps} tiers={tiers} />}
        </div>

        {log.length > 0 && <section class="hex-crawl__journey flow">
          <span class="label">Journey</span>
          <ol>
            {log.map((entry, i) => (
              <li key={i}>
                <Button variant="ghost" class="hex-crawl__journey-row" aria-pressed={i === at} onClick={() => setShown(i === log.length - 1 ? undefined : i)}>
                  <span class="hex-crawl__journey-number">{i + 1}</span>
                  <span>{maps[entry.map]!.name}</span>
                  <span>{entry.dice[0]!.relationship!.name}</span>
                  <span class="hex-crawl__journey-dice">T{entry.dice[0]!.face} R{entry.dice[1]!.face} C{entry.dice[2]!.face}</span>
                </Button>
              </li>
            ))}
          </ol>
          <div class="hex-crawl__journey-actions">
            <Button variant="link" onClick={() => { setLog(log.slice(0, -1)); setShown(undefined); }}>Undo hex</Button>
            <Button variant="link" onClick={() => { setLog([]); setShown(undefined); }}>New journey</Button>
          </div>
        </section>}
      </div>

      <aside class="hex-crawl__reference flow" aria-label="Reference">
        <a class="hex-crawl__map" href={map.href}>
          <span dangerouslySetInnerHTML={{ __html: map.diagram }} />
          <span class="ref-link">{map.name}</span>
        </a>
        <TerrainTable label={`${map.name} terrain`} scenery={map.scenery} {...(hex?.map === index && { current: TERRAIN.indexOf(hex.dice[0]!.relationship!) + 1 })} />
        {tiers.length > 0 && <CombinationTable tiers={tiers} />}
        <Details summary="Campaign travel notes">
          <div class="rules-text" dangerouslySetInnerHTML={{ __html: guide }} />
        </Details>
      </aside>
    </div>
  );
}

/** One hex: Terrain's relationship and scenery, Risk on its meter, Chaos in its band, and each die's combination. */
export function HexCard({ number, hex, currentPace, maps, tiers }: { number: number; hex: Hex; currentPace: string; maps: HexMap[]; tiers: CombinationTier[] }) {
  const [terrain, risk, chaos] = hex.dice as [DieResult, DieResult, DieResult];
  const level = riskLevel(risk.total);
  const band = chaosBand(chaos.total);
  const streaks = hex.dice.flatMap((die, i) => (die.streak > 1 ? [{ die, axis: axes[i]!, tier: tiers.find((t) => t.tier === die.tier) }] : []));
  return (
    <article class="hex-crawl__hex">
      <header class="hex-crawl__hex-head">
        <strong>Hex {number} · {maps[hex.map]!.name}</strong>
        {hex.pace !== currentPace && <span>{hex.pace}</span>}
      </header>
      <div class="hex-crawl__reading">
        <span class="label">Terrain {score(terrain)}</span>
        <p><strong>{terrain.relationship!.name}.</strong> {terrain.relationship!.line}{terrain.scenery && <> <em>{terrain.scenery}</em></>}</p>
      </div>
      <div class="hex-crawl__reading">
        <span class="label">Risk {score(risk)}</span>
        <span class="hex-crawl__meter" role="meter" aria-valuemin={1} aria-valuemax={6} aria-valuenow={level} aria-label="Risk, from Safe to Dangerous">
          {Array.from({ length: 6 }, (_, i) => <span key={i} class="hex-crawl__cell" data-on={i < level || undefined} />)}
        </span>
        <span class="hex-crawl__ends" aria-hidden="true"><span>Safe</span><span>Dangerous</span></span>
      </div>
      <div class="hex-crawl__reading">
        <span class="label">Chaos {score(chaos)}</span>
        <span class="hex-crawl__bands">
          {BANDS.map(({ band: b, label }) => <span key={b} class="hex-crawl__band" data-on={b === band || undefined} aria-current={b === band || undefined}>{label}</span>)}
        </span>
      </div>
      {streaks.map(({ die, axis, tier }) => (
        <p key={axis} class="hex-crawl__combination">
          <strong>{die.tier} · {axis} {die.face} ×{die.streak}.</strong>
          {tier && <> {tier.encounter} <span class="hex-crawl__combat">{tier.combat}</span></>}
        </p>
      ))}
    </article>
  );
}
