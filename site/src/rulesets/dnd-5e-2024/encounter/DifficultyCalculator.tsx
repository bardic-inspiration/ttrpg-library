// The difficulty calculator (docs/site/templates.md#difficulty-calculator), an island on the encounter page. It is
// one container: the encounter's total XP first, large, with E beside it and what it reads for the party,
// and, when it has several creature parts or a spawn table, an expandable list of each part's XP below; the
// party's three budgets; then the party, entered as a size and a level for each member, each member
// optionally taken from the library's characters. The party starts at four characters of level 1 and is
// kept in local storage (`site/src/lib/party.ts`), so it carries to the next encounter. It renders
// nothing until it mounts, so without JavaScript the page shows only the encounter's XP and E.
import { useEffect, useState } from 'preact/hooks';
import { DIFFICULTIES, difficultyOf, partyBudget } from '#rulesets/dnd-5e-2024/difficulty.ts';
import type { Budget, Difficulty, DifficultyResult, XpSpan } from '#rulesets/dnd-5e-2024/types.ts';
import { clampLevel, MAX_LEVEL, MAX_PARTY, onPartyChange, readParty, writeParty, type PartyCharacter } from '../lib/party.ts';
import Button, { buttonClass } from '#site/components/shared/Button.tsx';
import { Details } from '#site/components/shared/Disclosure.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import Popover from '#site/components/shared/Popover.tsx';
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
  const { total } = encounter;
  // One creature part with no spawn rows is the total itself; more, or a spawn table's rows, fold under it.
  const detailed = encounter.parts.length > 1 || encounter.parts.some((part) => part.rows);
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
          <p class="calculator__xp">
            <strong>{total.min === total.max ? formatXp(total.min) : formatSpan(total)}</strong>
            {environment && <span class="calculator__environment">Environment {environment}</span>}
          </p>
          {total.min === total.max && (
            <p class="calculator__verdict">
              For your party: <strong>{reads(total.min)}</strong>
            </p>
          )}
          {detailed && (
            <Details class="calculator__breakdown" summary="Breakdown">
              <ol class="calculator__steps">
                {encounter.parts.map((part, i) => (
                  <li key={i} class="calculator__step">
                    <span class="calculator__step-number" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <p class="calculator__step-line">
                        <span class="label">{part.label}</span>
                        {!part.rows && (
                          <>
                            <strong>{formatXp(part.xp.min)}</strong>
                            <strong class="calculator__verdict">{reads(part.xp.min)}</strong>
                          </>
                        )}
                      </p>
                      {part.rows && (
                        <ul class="calculator__step-rows">
                          {part.rows.map((row) => (
                            <li key={row.difficulty}>
                              <span class="label">{labels[row.difficulty]} row</span>
                              <strong>{formatXp(row.xp.average)}</strong>
                              <span class="calculator__span">{formatSpan(row.xp)}</span>
                              <strong class="calculator__verdict">{reads(row.xp.average)}</strong>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {encounter.parts.some((part) => part.rows) && (
                <p class="calculator__environment">A spawn table shows average XP per row, then its minimum to maximum.</p>
              )}
            </Details>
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
                {characters.length > 0 && (
                  <Popover
                    id={`calculator-library-${i}`}
                    label="Characters library"
                    class="calculator__library"
                    buttonClass={buttonClass('secondary')}
                    active={picked !== undefined}
                    trigger={
                      <>
                        <span>{picked ? picked.name : `Character ${i + 1}`}</span>
                        <span class="calculator__caret" aria-hidden="true">
                          ▾
                        </span>
                      </>
                    }
                  >
                    {(close) => (
                      <ul class="calculator__options">
                        {picked && (
                          <li>
                            <Button
                              variant="ghost"
                              class="calculator__option"
                              onClick={() => {
                                clear(i);
                                close();
                              }}
                            >
                              Clear<span class="visually-hidden"> character for member {i + 1}</span>
                            </Button>
                          </li>
                        )}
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
                )}
                <NumberField
                  id={`calculator-level-${i}`}
                  label={characters.length > 0 ? `${picked ? picked.name : `Character ${i + 1}`} level` : `Character ${i + 1}`}
                  {...(characters.length > 0 && { shortLabel: 'Level' })}
                  value={characterLevel}
                  min={1}
                  max={MAX_LEVEL}
                  onChange={(value) => setLevel(i, value)}
                />
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
