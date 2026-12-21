// The feat create form's sheet and margin Rules data panel (docs/site/create.md#the-feat-form).
import { useState } from 'preact/hooks';
import type { Ability, FeatCategory, FeatStats, Grant, Modifier } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import { ABILITIES, AbilityChips, CycleChip, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RulesDataEditor, { type GrantRow, type ModifierRow } from '#site/components/create/page/RulesDataEditor.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { FEAT_BENEFITS_INTRO, FEAT_REPEATABLE } from '#site/rulesets/dnd-5e-2024/lib/feat.ts';
import type { PageProps } from './types.ts';

const CATEGORIES: { value: FeatCategory; label: string }[] = [
  { value: 'origin', label: 'Origin Feat' },
  { value: 'general', label: 'General Feat' },
  { value: 'fighting-style', label: 'Fighting Style Feat' },
  { value: 'epic-boon', label: 'Epic Boon Feat' },
];

const ABILITY_NAME = new Map<string, string>(ABILITIES.map((ab) => [ab.id, ab.name]));

function formatRequires(req: NonNullable<FeatStats['requires']>): string {
  const names = req.abilities.map((id) => ABILITY_NAME.get(id) ?? id.toUpperCase());
  const join = req.join ?? 'or';
  const list =
    names.length === 0
      ? 'Ability'
      : names.length === 1
        ? names[0]!
        : `${names.slice(0, -1).join(', ')} ${join} ${names[names.length - 1]}`;
  return `${list} ${req.min}+`;
}

export default function FeatSheet({ draft, onChange, focus }: PageProps) {
  const stats = (draft.stats ?? { category: 'general' }) as FeatStats;
  const [addingPrereq, setAddingPrereq] = useState(false);

  const patch = (next: Partial<FeatStats>) => onChange({ ...draft, stats: { ...stats, ...next } });
  const omit = <K extends keyof FeatStats>(key: K) => {
    const next = { ...stats };
    delete next[key];
    onChange({ ...draft, stats: next });
  };

  const hasLevel = stats.level !== undefined;
  const hasRequires = stats.requires !== undefined;
  const hasPrereqText = stats.prerequisite !== undefined;
  const hasAnyPrereq = hasLevel || hasRequires || hasPrereqText;
  const canAddPrereq = !hasLevel || !hasRequires || !hasPrereqText;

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
            onChange={(category) => patch({ category: category as FeatCategory })}
          />
          {hasAnyPrereq && (
            <span class="feat-prereq" role="group" aria-label="Prerequisites">
              {' ('}Prerequisite:{' '}
              {hasLevel && (
                <span class="feat-prereq__part">
                  <Scrub
                    label="Minimum level"
                    path="level"
                    value={stats.level!}
                    min={2}
                    max={20}
                    format={(n) => `Level ${n}+`}
                    onChange={(level) => patch({ level })}
                  />
                  <Button variant="ghost" label="Remove level prerequisite" onClick={() => omit('level')}>
                    ×
                  </Button>
                </span>
              )}
              {hasLevel && (hasRequires || hasPrereqText) && ', '}
              {hasRequires && (
                <span class="feat-prereq__part">
                  <EditableLine
                    path="requires"
                    inline
                    label="Ability prerequisite"
                    controls={['requires.abilities', 'requires.min', 'requires.join']}
                    actions={
                      <Button variant="ghost" onClick={() => omit('requires')}>
                        Remove
                      </Button>
                    }
                    editor={
                      <>
                        <AbilityChips
                          label="Required abilities"
                          path="requires.abilities"
                          value={stats.requires!.abilities}
                          onChange={(abilities) => {
                            const next: NonNullable<FeatStats['requires']> = {
                              ...stats.requires!,
                              abilities: abilities as Ability[],
                            };
                            if (abilities.length < 2) delete next.join;
                            patch({ requires: next });
                          }}
                        />
                        <Scrub
                          label="Minimum ability score"
                          path="requires.min"
                          value={stats.requires!.min}
                          min={1}
                          max={30}
                          format={(n) => `${n}+`}
                          onChange={(min) => patch({ requires: { ...stats.requires!, min } })}
                        />
                        {stats.requires!.abilities.length >= 2 && (
                          <CycleChip
                            label="Ability join"
                            path="requires.join"
                            value={stats.requires!.join ?? 'or'}
                            options={['or', 'and']}
                            onChange={(join) => patch({ requires: { ...stats.requires!, join: join as 'and' | 'or' } })}
                          />
                        )}
                      </>
                    }
                  >
                    {formatRequires(stats.requires!)}
                  </EditableLine>
                </span>
              )}
              {hasRequires && hasPrereqText && ', '}
              {hasPrereqText && (
                <span class="feat-prereq__part">
                  <EditText
                    label="Prerequisite text"
                    path="prerequisite"
                    value={stats.prerequisite ?? ''}
                    placeholder="Prerequisite"
                    onChange={(val) => {
                      if (val === undefined) omit('prerequisite');
                      else patch({ prerequisite: val });
                    }}
                  />
                  <Button variant="ghost" label="Remove prerequisite text" onClick={() => omit('prerequisite')}>
                    ×
                  </Button>
                </span>
              )}
              {')'}
            </span>
          )}
          {canAddPrereq && !addingPrereq && (
            <GhostAdd label="Prerequisite" onAdd={() => setAddingPrereq(true)} />
          )}
          {canAddPrereq && addingPrereq && (
            <span class="feat-prereq-picker" role="group" aria-label="Add prerequisite">
              {!hasLevel && (
                <GhostAdd
                  label="Level"
                  onAdd={() => {
                    patch({ level: 4 });
                    setAddingPrereq(false);
                    queueMicrotask(() => focus('level'));
                  }}
                />
              )}
              {!hasRequires && (
                <GhostAdd
                  label="Ability"
                  openPath="requires"
                  onAdd={() => {
                    patch({ requires: { abilities: ['str'], min: 13 } });
                    setAddingPrereq(false);
                  }}
                />
              )}
              {!hasPrereqText && (
                <GhostAdd
                  label="Text"
                  onAdd={() => {
                    patch({ prerequisite: '' });
                    setAddingPrereq(false);
                    queueMicrotask(() => focus('prerequisite'));
                  }}
                />
              )}
              <Button variant="ghost" label="Cancel adding prerequisite" onClick={() => setAddingPrereq(false)}>
                ×
              </Button>
            </span>
          )}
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
                  <RulesTextBody {...(item.name && { label: item.name })} text={item.text} />
                ) : (
                  <span class="page-placeholder">Empty benefit</span>
                )
              }
              render={(item, i, update) => (
                <>
                  <EditText
                    label={`Benefit ${i + 1} name`}
                    path={`benefits.${i}.name`}
                    value={item.name}
                    placeholder="Benefit name"
                    onChange={(name) => update({ ...item, name: name ?? '' })}
                  />
                  <EditText
                    label={`Benefit ${i + 1} text`}
                    path={`benefits.${i}.text`}
                    prose
                    value={item.text}
                    onChange={(text) => update({ ...item, text: text ?? '' })}
                  />
                </>
              )}
            />
          </>
        ) : (
          <>
            <EditText
              label="Benefit text"
              path="text"
              prose
              value={stats.text ?? ''}
              placeholder="Feat benefit text"
              onChange={(text) => patch({ text: text ?? '' })}
            />
            <GhostAdd
              label="Benefit"
              openPath="benefits.0"
              onAdd={() => {
                const rest = { ...stats, benefits: [{ name: '', text: '' }] };
                delete rest.text;
                onChange({ ...draft, stats: rest });
              }}
            />
          </>
        )}

        <div class="feat-repeatable">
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
            <div class="feat-repeatable__body">
              <strong>{FEAT_REPEATABLE}.</strong>{' '}
              <EditText
                label="Repeatable text"
                path="repeatable"
                prose
                value={stats.repeatable ?? ''}
                placeholder="You can take this feat more than once."
                onChange={(repeatable) => patch({ repeatable: repeatable ?? '' })}
              />
            </div>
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
        kind="modifiers"
        label="Modifiers"
        path="modifiers"
        value={stats.modifiers as unknown as readonly ModifierRow[] | undefined}
        onChange={setModifiers}
      />
      <RulesDataEditor
        kind="grants"
        label="Grants"
        path="grants"
        value={stats.grants as unknown as readonly GrantRow[] | undefined}
        onChange={setGrants}
      />
    </div>
  );
}
