// The difficulty calculator (docs/site.md#difficulty-calculator), an island on the encounter page. It is
// one container: the encounter's XP first, large, with E beside it and what it reads for the party; the
// party's three budgets; then the party, entered as a size and a level for each member, each member
// optionally taken from the library's characters. The party starts at four characters of level 1 and is
// kept in local storage (`site/src/lib/party.ts`), so it carries to the next encounter. It renders
// nothing until it mounts, so without JavaScript the page shows only the encounter's XP and E.
import { useEffect, useState } from 'preact/hooks';
import { DIFFICULTIES, difficultyOf, partyBudget } from '../../../../rulesets/dnd-5e-2024/difficulty.ts';
import type { Budget, Difficulty, DifficultyResult, XpSpan } from '../../../../rulesets/dnd-5e-2024/types.ts';
import { clampLevel, MAX_LEVEL, MAX_PARTY, onPartyChange, readParty, writeParty, type PartyCharacter } from '../../lib/party.ts';
import Button, { buttonClass } from '../shared/Button.tsx';
import NumberField from '../shared/NumberField.tsx';
import Popover from '../shared/Popover.tsx';
import './calculator.css';

/** One creature part's side: its label and XP, and a spawn table's rows in difficulty order. */
export interface CreaturePartXp {
  label: string;
  xp: { min: number; max: number };
  rows?: { difficulty: Difficulty; xp: XpSpan }[];
}

/** The encounter's side: each creature part, and the total with base XP. */
export interface EncounterXp {
  parts: CreaturePartXp[];
  total: { min: number; max: number };
  /** The total line's label, "Total XP". */
  totalLabel: string;
}

export interface DifficultyCalculatorProps {
  /** The XP Budget per Character table, levels 1–20. */
  budgets: Budget[];
  encounter: EncounterXp;
  /** The encounter's environment multiplier as the page says it, "×1.25 (note)". */
  environment: string;
  /** Each difficulty's display name, from the ruleset's vocabulary. */
  labels: Record<DifficultyResult, string>;
  /** The library's characters, each offered to fill a party member. */
  characters?: PartyCharacter[];
  /** The heading level of the calculator's own headings. */
  level?: 3 | 4;
  /** Set in tests: render as mounted, without waiting for the effect. */
  ready?: boolean;
}

/** XP as the page shows it: whole, with thousands separators. The comparison uses the unrounded value. */
export const formatXp = (xp: number): string => `${Math.round(xp).toLocaleString('en-US')} XP`;

/** The same, as a span: "75 – 150 XP". */
const formatSpan = ({ min, max }: { min: number; max: number }): string => `${Math.round(min).toLocaleString('en-US')} – ${formatXp(max)}`;

export default function DifficultyCalculator({ budgets, encounter, environment, labels, characters = [], level = 3, ready = false }: DifficultyCalculatorProps) {
  const [party, setParty] = useState<number[] | null>(ready ? readParty() : null);
  // The library character each member was taken from, by position. It names the member only while the
  // member's level is still that character's.
  const [picks, setPicks] = useState<Record<number, PartyCharacter>>({});

  useEffect(() => {
    setParty(readParty());
    return onPartyChange(() => setParty(readParty()));
  }, []);

  if (!party) return null;

  const Heading = `h${level}` as 'h3' | 'h4';
  const budget = partyBudget(party, { xpBudgetPerCharacter: budgets });
  const reads = (xp: number) => labels[difficultyOf(xp, budget)];
  const setSize = (size: number) => writeParty(Array.from({ length: size }, (_, i) => party[i] ?? party[party.length - 1] ?? 1));
  const setLevel = (i: number, value: number) => writeParty(party.map((l, j) => (j === i ? value : l)));
  const pick = (i: number, character: PartyCharacter) => {
    setPicks({ ...picks, [i]: character });
    setLevel(i, clampLevel(character.level));
  };
  const clear = (i: number) => {
    const { [i]: _dropped, ...rest } = picks;
    setPicks(rest);
  };

  return (
    <div class="calculator">
      <section class="calculator__result" aria-label="Encounter XP for your party">
        <div aria-live="polite">
          {encounter.parts.length === 0 ? (
            <>
              <p class="calculator__xp">
                <strong>{formatXp(encounter.total.min)}</strong>
                <span class="calculator__environment">Environment {environment}</span>
              </p>
              <p class="calculator__verdict">
                For your party: <strong>{reads(encounter.total.min)}</strong>
              </p>
            </>
          ) : (
            <>
              <ul class="calculator__rows">
                {encounter.parts.map((part, i) =>
                  part.rows ? (
                    <li key={i} class="calculator__part">
                      <span class="label">{part.label}</span>
                      <ul class="calculator__rows">
                        {part.rows.map((row) => (
                          <li key={row.difficulty}>
                            <span class="label">{labels[row.difficulty]} row</span>
                            <strong class="calculator__xp">{formatXp(row.xp.average)}</strong>
                            <span class="calculator__span">{formatSpan(row.xp)}</span>
                            <strong class="calculator__verdict">{reads(row.xp.average)}</strong>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ) : (
                    <li key={i} class="calculator__part">
                      <span class="label">{part.label}</span>
                      <strong class="calculator__xp">{formatXp(part.xp.min)}</strong>
                      <strong class="calculator__verdict">{reads(part.xp.min)}</strong>
                    </li>
                  ),
                )}
                <li class="calculator__total">
                  <span class="label">{encounter.totalLabel}</span>
                  <strong class="calculator__xp">{encounter.total.min === encounter.total.max ? formatXp(encounter.total.min) : formatSpan(encounter.total)}</strong>
                </li>
              </ul>
              <p class="calculator__environment">A spawn table shows average XP per row, then its minimum to maximum. Environment {environment}</p>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="calculator-budgets">
        <Heading id="calculator-budgets">Party budget</Heading>
        <dl class="calculator__budgets">
          {DIFFICULTIES.map((d) => (
            <div key={d}>
              <dt>{labels[d]}</dt>
              <dd>{formatXp(budget[d])}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="calculator-party">
        <Heading id="calculator-party">Your party</Heading>
        <NumberField id="calculator-size" label="Party size" value={party.length} min={1} max={MAX_PARTY} onChange={setSize} />
        <ol class="calculator__characters">
          {party.map((characterLevel, i) => {
            const picked = picks[i]?.level === characterLevel ? picks[i] : undefined;
            return (
              <li key={i} class="calculator__character">
                <NumberField
                  id={`calculator-level-${i}`}
                  label={picked ? picked.name : `Character ${i + 1}`}
                  value={characterLevel}
                  min={1}
                  max={MAX_LEVEL}
                  onChange={(value) => setLevel(i, value)}
                />
                {characters.length > 0 && (
                  <>
                    <Popover
                      id={`calculator-library-${i}`}
                      label="Characters library"
                      class="calculator__library"
                      buttonClass={buttonClass('secondary')}
                      active={picked !== undefined}
                      trigger={picked ? 'Change character' : 'Pick from library'}
                    >
                      {(close) => (
                        <ul class="calculator__options">
                          {characters.map((c) => (
                            <li key={c.id}>
                              <Button
                                variant="ghost"
                                class="calculator__option"
                                onClick={() => {
                                  pick(i, c);
                                  close();
                                }}
                              >
                                <span>{c.name}</span>
                                <span class="meta">Level {c.level}</span>
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Popover>
                    {picked && (
                      <Button variant="ghost" onClick={() => clear(i)}>
                        Clear<span class="visually-hidden"> character for member {i + 1}</span>
                      </Button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
