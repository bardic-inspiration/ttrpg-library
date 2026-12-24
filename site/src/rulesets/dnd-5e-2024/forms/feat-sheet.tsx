// The feat create form's sheet and margin Rules data panel (docs/site/create.md#the-feat-form).
import type { Ability, FeatCategory, FeatStats, Grant, Modifier } from '#rulesets/dnd-5e-2024/types.ts';
import { ABILITIES, AbilityChips, AbilityJoin, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import { Field, Fields, Optional } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RulesDataEditor, { type GrantRow, type ModifierRow } from '#site/components/create/page/RulesDataEditor.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import PrintedText, { PrintedInline } from '#site/components/create/page/PrintedText.tsx';
import SuggestText from '#site/components/create/page/SuggestText.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { FEAT_BENEFITS_INTRO, FEAT_REPEATABLE } from '#site/rulesets/dnd-5e-2024/lib/feat.ts';
import { list, sayText, toPlain } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { CATEGORY_LEVEL, FIGHTING_STYLE_PREREQUISITE, inCategory, lacksIncrease, withIncrease } from './feat.ts';
import type { PageProps } from './types.ts';
import { name as vocabularyName, valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

const CATEGORIES = valuesOf<FeatCategory>('featCategory').map((value) => ({ value, label: `${vocabularyName('featCategory', value)} Feat` }));

const ABILITY_NAME = new Map<string, string>(ABILITIES.map((ab) => [ab.id, ab.name]));

type Requires = NonNullable<FeatStats['requires']>;

/** An ability prerequisite as the SRD prints it: "Strength or Dexterity 13+". */
const requiresText = (req: Requires): string => `${toPlain(list(req.abilities.map((id) => ABILITY_NAME.get(id) ?? id.toUpperCase()), req.join ?? 'or'))} ${req.min}+`;

/** The prerequisites the SRD's feats print that no field holds. */
// Read at use: this module and `feat.ts` import each other.
const prerequisites = () => [FIGHTING_STYLE_PREREQUISITE, 'Spellcasting Feature'];

export default function FeatSheet({ draft, onChange }: PageProps) {
  const stats = (draft.stats ?? { category: 'general' }) as FeatStats;

  const patch = (next: Partial<FeatStats>) => onChange({ ...draft, stats: { ...stats, ...next } });
  const omit = <K extends keyof FeatStats>(key: K) => {
    const next = { ...stats };
    delete next[key];
    onChange({ ...draft, stats: next });
  };

  const { level, requires, prerequisite } = stats;
  /** The abilities as data and as printed: the words follow them until the author writes their own. */
  const setRequires = (next: Requires | undefined) => {
    const { requires: _requires, prerequisite: words, ...rest } = stats;
    const own = words !== undefined && words !== '' && !(requires && words === requiresText(requires));
    const printed = own ? words : next && requiresText(next);
    onChange({ ...draft, stats: { ...rest, ...(next && { requires: next }), ...(printed !== undefined && { prerequisite: printed }) } });
  };

  const benefits = stats.benefits ?? [];
  const hasBenefits = benefits.length > 0;
  const isRepeatable = stats.repeatable !== undefined;

  return (
    <StatBlock name={`${draft.name || 'Feat'} feat`} type="feat">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Feat name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <div class="statblock-header__subtitle">
          <ListPick
            label="Category"
            path="category"
            value={stats.category ?? 'general'}
            options={CATEGORIES}
            onChange={(category) => onChange({ ...draft, stats: inCategory(stats, category as FeatCategory) })}
          />
          {' '}
          <EditableLine
            path="prerequisites"
            inline
            label="Prerequisites"
            controls={['level', 'requires', 'requires.abilities', 'requires.min', 'requires.join', 'prerequisite']}
            editor={
              <Fields>
                <Field label="Level">
                  <Optional label="Level" present={level !== undefined} onAdd={() => patch({ level: CATEGORY_LEVEL[stats.category] ?? 4 })} onRemove={() => omit('level')}>
                    <Scrub label="Minimum level" path="level" value={level ?? 4} min={2} max={20} format={(n) => `${n}+`} onChange={(next) => patch({ level: next })} />
                  </Optional>
                </Field>
                <Field label="Ability score" path="requires">
                  <Optional label="Ability score" present={requires !== undefined} onAdd={() => setRequires({ abilities: ['str'], min: 13 })} onRemove={() => setRequires(undefined)}>
                    {requires && (
                      <>
                        <AbilityChips
                          label="Required abilities"
                          path="requires.abilities"
                          value={requires.abilities}
                          onChange={(abilities) => {
                            const { join, ...rest } = requires;
                            setRequires({ ...rest, abilities: abilities as Ability[], ...(abilities.length > 1 && join && { join }) });
                          }}
                        />
                        {requires.abilities.length > 1 && (
                          <AbilityJoin label="Whether any one is required, or all" path="requires.join" abilities={requires.abilities} value={requires.join ?? 'or'} onChange={(join) => setRequires({ ...requires, join })} />
                        )}
                      </>
                    )}
                  </Optional>
                </Field>
                {requires && (
                  <Field label="At least">
                    <Scrub label="Minimum ability score" path="requires.min" value={requires.min} min={1} max={30} onChange={(min) => setRequires({ ...requires, min })} />
                  </Field>
                )}
                <Field label="Printed as">
                  <SuggestText
                    label="Prerequisite text"
                    path="prerequisite"
                    value={prerequisite}
                    options={[...(requires ? [requiresText(requires)] : []), ...prerequisites()]}
                    placeholder="none"
                    onChange={(next) => (next === undefined ? omit('prerequisite') : patch({ prerequisite: next }))}
                  />
                </Field>
              </Fields>
            }
          >
            (
            {level === undefined && !prerequisite ? (
              <span class="page-placeholder">prerequisite</span>
            ) : (
              <>
                Prerequisite: {level !== undefined && `Level ${level}+`}
                {level !== undefined && prerequisite && ', '}
                {prerequisite && <PrintedInline text={prerequisite} />}
              </>
            )}
            )
          </EditableLine>
        </div>
      </header>

      <div class="feat-body flow">
        {hasBenefits ? (
          <>
            <p>{FEAT_BENEFITS_INTRO}</p>
            <EntryList
              path="benefits"
              label="Benefits"
              noun="Benefit"
              items={benefits}
              onChange={(next) => {
                if (next.length === 0) {
                  const rest = { ...stats, text: stats.text ?? '' };
                  delete rest.benefits;
                  onChange({ ...draft, stats: rest });
                } else {
                  const rest = { ...stats, benefits: next };
                  delete rest.text;
                  onChange({ ...draft, stats: rest });
                }
              }}
              create={() => ({ name: '', text: '' })}
              controls={(i) => [`benefits.${i}.name`, `benefits.${i}.text`]}
              summary={(item) =>
                item.name || item.text ? (
                  <PrintedText {...(item.name && { label: item.name })} text={item.text} />
                ) : (
                  <span class="page-placeholder">Empty benefit</span>
                )
              }
              render={(item, i, update) => (
                <Fields>
                  <Field label="Name">
                    <EditText
                      label={`Benefit ${i + 1} name`}
                      path={`benefits.${i}.name`}
                      value={item.name}
                      placeholder="Benefit name"
                      onChange={(name) => update({ ...item, name: name ?? '' })}
                    />
                  </Field>
                  <EditText
                    label="Text"
                    path={`benefits.${i}.text`}
                    prose="rules"
                    value={item.text}
                    onChange={(text) => update({ ...item, text: text ?? '' })}
                  />
                </Fields>
              )}
            />
          </>
        ) : (
          <>
            <EditText
              label="Benefit"
              path="text"
              prose="rules"
              value={stats.text ?? ''}
              placeholder="Feat benefit text"
              onChange={(text) => patch({ text: text ?? '' })}
            />
            <GhostAdd
              label="Named benefits"
              path="benefits"
              openPath="benefits.0"
              onAdd={() => {
                // What's written becomes the first benefit's text.
                const rest = { ...stats, benefits: [{ name: '', text: stats.text ?? '' }] };
                delete rest.text;
                onChange({ ...draft, stats: rest });
              }}
            />
          </>
        )}

        {lacksIncrease(stats) && <GhostAdd label={sayText('feat.increaseName')} openPath="benefits.0" onAdd={() => onChange({ ...draft, stats: withIncrease(stats) })} />}

        <div class="flow">
          <ToggleChip
            label={FEAT_REPEATABLE}
            path="repeatable-toggle"
            value={isRepeatable}
            onChange={(pressed) => {
              if (pressed) patch({ repeatable: '' });
              else omit('repeatable');
            }}
          />
          {isRepeatable && (
            <EditText
              label={FEAT_REPEATABLE}
              hideLabel
              path="repeatable"
              prose="note"
              value={stats.repeatable ?? ''}
              onChange={(repeatable) => patch({ repeatable: repeatable ?? '' })}
            />
          )}
        </div>
      </div>
    </StatBlock>
  );
}

export function FeatMargin({ draft, onChange }: PageProps) {
  const stats = (draft.stats ?? { category: 'general' }) as FeatStats;

  const setModifiers = (modifiers: ModifierRow[] | undefined) => {
    const next = { ...stats };
    if (modifiers && modifiers.length > 0) next.modifiers = modifiers as unknown as Modifier[];
    else delete next.modifiers;
    onChange({ ...draft, stats: next });
  };

  const setGrants = (grants: GrantRow[] | undefined) => {
    const next = { ...stats };
    if (grants && grants.length > 0) next.grants = grants as unknown as Grant[];
    else delete next.grants;
    onChange({ ...draft, stats: next });
  };

  return (
    <div class="flow">
      <RulesDataEditor
        lines
        kind="modifiers"
        label="Modifiers"
        path="modifiers"
        value={stats.modifiers as unknown as readonly ModifierRow[] | undefined}
        onChange={setModifiers}
      />
      <RulesDataEditor
        lines
        kind="grants"
        label="Grants"
        path="grants"
        value={stats.grants as unknown as readonly GrantRow[] | undefined}
        onChange={setGrants}
      />
    </div>
  );
}
