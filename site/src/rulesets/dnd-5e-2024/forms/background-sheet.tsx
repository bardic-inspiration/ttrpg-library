// The background create form's sheet (docs/site/create.md#the-background-form).
import { phrases } from '#rulesets/dnd-5e-2024/index.ts';
import type { Ability, BackgroundStats, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { AbilityChips, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import { Field, Fields } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import RefPick from '#site/components/create/page/RefPick.tsx';
import StartingEquipmentCard from '#site/components/create/page/StartingEquipmentCard.tsx';
import { EQUIPMENT_GROUPS } from '#site/components/create/page/RulesDataEditor.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { name as vocabularyName } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { comesInKinds, packageWorth } from './equipment-facts.ts';
import type { PageProps } from './types.ts';
import { refName } from '#site/lib/create/ref-name.ts';

/** The skills a background picks from, in the phrase book's order and wording. */
const SKILLS = Object.keys((phrases.vocabulary as Record<string, Record<string, string>>).skill ?? {});

type LibraryRecord = { type: string; id: string; name: string; facets?: Record<string, unknown> };

/** Whether a feat is an origin feat, by the facet the library's index keeps under its path. */
function isOriginFeat(record: LibraryRecord): boolean {
  return record.facets?.['stats.category'] === 'origin';
}

export default function BackgroundSheet({ draft, onChange, library = [], rules }: PageProps) {
  const stats = (draft.stats ?? {
    abilities: [],
    feat: { ref: '' },
    skills: [],
    tool: { ref: '' },
    equipment: [],
  }) as BackgroundStats;

  const patch = (next: Partial<BackgroundStats>) => onChange({ ...draft, stats: { ...stats, ...next } });

  const records = library as LibraryRecord[];
  const feats = records.filter((r) => r.type === 'feat');
  const featNames = new Map(feats.map((r) => [`feat/${r.id}`, r.name]));

  const equipment = records.filter((r) => r.type === 'equipment').sort((a, b) => a.name.localeCompare(b.name));
  const equipNames = new Map(equipment.map((r) => [`equipment/${r.id}`, r.name]));

  const feat = stats.feat ?? { ref: '' };
  const featName = feat.ref ? refName(feat.ref, featNames) : '';
  const featSummary = featName
    ? `${featName}${feat.note ? ` (${feat.note})` : ''} (see “Feats”)`
    : undefined;

  const skills = stats.skills ?? [];
  const skillsSummary =
    skills.length > 0
      ? skills.map((id) => vocabularyName('skill', id)).join(' and ')
      : undefined;

  const tool = stats.tool ?? { ref: '' };
  const toolName = tool.ref ? refName(tool.ref, equipNames) : '';
  const toolWithNote = toolName ? `${toolName}${tool.note ? ` (${tool.note})` : ''}` : '';
  const toolSummary = toolWithNote
    ? tool.choose
      ? `Choose one kind of ${toolWithNote}`
      : toolWithNote
    : undefined;

  const options = stats.equipment ?? [];

  const updateOption = (index: number, nextOption: StartingOption) => {
    const next = options.slice();
    next[index] = nextOption;
    patch({ equipment: next });
  };

  const removeOption = (index: number) => {
    patch({ equipment: options.filter((_, i) => i !== index) });
  };

  const toggleSkill = (id: string, pressed: boolean) => {
    if (pressed) {
      if (skills.includes(id) || skills.length >= 2) return;
      patch({ skills: [...skills, id] });
    } else {
      patch({ skills: skills.filter((s) => s !== id) });
    }
  };

  return (
    <StatBlock name={`${draft.name || 'Background'} background`} type="background">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Background name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
      </header>

      <Facts>
        <dt>Ability Scores</dt>
        <dd>
          <AbilityChips
            label="Ability Scores"
            path="abilities"
            value={stats.abilities ?? []}
            max={3}
            onChange={(abilities) => patch({ abilities: abilities as Ability[] })}
          />
        </dd>

        <dt>Feat</dt>
        <dd>
          <EditableLine
            path="feat"
            empty={!featSummary}
            label="Feat"
            controls={['feat.ref', 'feat.note']}
            editor={
              <Fields>
                <Field label="Feat">
                <RefPick
                  label="Feat"
                  path="feat.ref"
                  value={feat.ref}
                  records={feats}
                  placeholder="Choose a feat…"
                  groups={[
                    { label: 'Origin Feats', has: isOriginFeat },
                    { label: 'Other Feats', has: (r) => !isOriginFeat(r) },
                  ]}
                  onChange={(ref) => patch({ feat: { ...feat, ref } })}
                />
                </Field>
                <Field label="Note">
                <EditText
                  label="Feat note"
                  path="feat.note"
                  value={feat.note ?? ''}
                  placeholder="such as Cleric"
                  onChange={(note) => {
                    const nextFeat = { ...feat };
                    if (note) nextFeat.note = note;
                    else delete nextFeat.note;
                    patch({ feat: nextFeat });
                  }}
                />
                </Field>
              </Fields>
            }
          >
            {featSummary ?? <span class="page-placeholder">Choose an origin feat</span>}
          </EditableLine>
        </dd>

        <dt>Skill Proficiencies</dt>
        <dd>
          <EditableLine
            path="skills"
            empty={!skillsSummary}
            label="Skill Proficiencies"
            editor={
              <div class="page-chip-group" role="group" aria-label="Skill Proficiencies">
                {SKILLS.map((skill) => (
                  <ToggleChip key={skill} label={vocabularyName('skill', skill)} value={skills.includes(skill)} onChange={(pressed) => toggleSkill(skill, pressed)} />
                ))}
              </div>
            }
          >
            {skillsSummary ?? <span class="page-placeholder">Choose two skills</span>}
          </EditableLine>
        </dd>

        <dt>Tool Proficiency</dt>
        <dd>
          <EditableLine
            path="tool"
            empty={!toolSummary}
            label="Tool Proficiency"
            controls={['tool.ref', 'tool.note', 'tool.choose']}
            editor={
              <Fields>
                <Field label="Tool">
                <RefPick
                  label="Tool"
                  path="tool.ref"
                  value={tool.ref}
                  records={equipment}
                  placeholder="Choose a tool…"
                  groups={EQUIPMENT_GROUPS}
                  onChange={(ref) => {
                    const next = { ...tool, ref };
                    // A tool of several kinds is one kind of it; one picked in its place keeps no such choice.
                    if (comesInKinds(ref, rules)) next.choose = true;
                    else if (comesInKinds(tool.ref, rules)) delete next.choose;
                    patch({ tool: next });
                  }}
                />
                </Field>
                <Field label="Note">
                <EditText
                  label="Tool note"
                  path="tool.note"
                  value={tool.note ?? ''}
                  placeholder="none"
                  onChange={(note) => {
                    const nextTool = { ...tool };
                    if (note) nextTool.note = note;
                    else delete nextTool.note;
                    patch({ tool: nextTool });
                  }}
                />
                </Field>
                <Field label="Pick">
                <ToggleChip
                  label="Choose one kind"
                  path="tool.choose"
                  value={Boolean(tool.choose)}
                  onChange={(pressed) => {
                    const nextTool = { ...tool };
                    if (pressed) nextTool.choose = true;
                    else delete nextTool.choose;
                    patch({ tool: nextTool });
                  }}
                />
                </Field>
              </Fields>
            }
          >
            {toolSummary ?? <span class="page-placeholder">Choose a tool</span>}
          </EditableLine>
        </dd>

        <dt>Equipment</dt>
        <dd data-control-path="equipment">
          <div class="page-rows">
            {options.map((option, i) => (
              <StartingEquipmentCard
                key={i}
                index={i}
                path={`equipment.${i}`}
                option={option}
                library={library}
                canRemove={options.length > 1}
                onChange={(nextOption) => updateOption(i, nextOption)}
                onRemove={() => removeOption(i)}
                worth={packageWorth(option, { rules, records: equipment })}
              />
            ))}
            <GhostAdd
              label="Equipment option"
              openPath={`equipment.${options.length}`}
              onAdd={() => patch({ equipment: [...options, { items: [] }] })}
            />
          </div>
        </dd>
      </Facts>

      <div class="background-body flow">
        <EditText
          label="Description"
          path="description"
          prose="lore"
          value={draft.description ?? ''}
          placeholder="Background description"
          onChange={(description) => onChange({ ...draft, description: description || undefined })}
        />
      </div>
    </StatBlock>
  );
}
