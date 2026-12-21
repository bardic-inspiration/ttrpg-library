// The background create form's sheet (docs/site/create.md#the-background-form).
import { phrases } from '#rulesets/dnd-5e-2024/index.ts';
import type { Ability, BackgroundStats, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { AbilityChips, ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import RefPick from '#site/components/create/page/RefPick.tsx';
import StartingEquipmentCard from '#site/components/create/page/StartingEquipmentCard.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { name as vocabularyName } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import type { PageProps } from './types.ts';

/** The skills a background picks from, in the phrase book's order and wording. */
const SKILLS = Object.keys((phrases.vocabulary as Record<string, Record<string, string>>).skill ?? {});

type LibraryRecord = { type: string; id: string; name: string; facets?: Record<string, unknown> };

function isOriginFeat(record: LibraryRecord): boolean {
  return record.facets?.category === 'origin';
}

export default function BackgroundSheet({ draft, onChange, library = [] }: PageProps) {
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
  const featName = feat.ref ? (featNames.get(feat.ref) ?? feat.ref.replace(/^feat\//, '')) : '';
  const featSummary = featName
    ? `${featName}${feat.note ? ` (${feat.note})` : ''} (see “Feats”)`
    : undefined;

  const skills = stats.skills ?? [];
  const skillsSummary =
    skills.length > 0
      ? skills.map((id) => vocabularyName('skill', id)).join(' and ')
      : undefined;

  const tool = stats.tool ?? { ref: '' };
  const toolName = tool.ref ? (equipNames.get(tool.ref) ?? tool.ref.replace(/^equipment\//, '')) : '';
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

      <dl class="facts" data-layout="lines">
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
            label="Feat"
            controls={['feat.ref', 'feat.note']}
            editor={
              <div class="flow">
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
                <EditText
                  label="Feat note"
                  path="feat.note"
                  value={feat.note ?? ''}
                  placeholder="Note (e.g. Cleric)"
                  onChange={(note) => {
                    const nextFeat = { ...feat };
                    if (note) nextFeat.note = note;
                    else delete nextFeat.note;
                    patch({ feat: nextFeat });
                  }}
                />
              </div>
            }
          >
            {featSummary ?? <span class="page-placeholder">Choose an origin feat</span>}
          </EditableLine>
        </dd>

        <dt>Skill Proficiencies</dt>
        <dd>
          <EditableLine
            path="skills"
            label="Skill Proficiencies"
            editor={
              <div class="page-ability-chips" role="group" aria-label="Skill Proficiencies">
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
            label="Tool Proficiency"
            controls={['tool.ref', 'tool.note', 'tool.choose']}
            editor={
              <div class="flow">
                <RefPick
                  label="Tool"
                  path="tool.ref"
                  value={tool.ref}
                  records={equipment}
                  placeholder="Choose a tool…"
                  onChange={(ref) => patch({ tool: { ...tool, ref } })}
                />
                <EditText
                  label="Tool note"
                  path="tool.note"
                  value={tool.note ?? ''}
                  placeholder="Note"
                  onChange={(note) => {
                    const nextTool = { ...tool };
                    if (note) nextTool.note = note;
                    else delete nextTool.note;
                    patch({ tool: nextTool });
                  }}
                />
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
              </div>
            }
          >
            {toolSummary ?? <span class="page-placeholder">Choose a tool</span>}
          </EditableLine>
        </dd>

        <dt>Equipment</dt>
        <dd data-control-path="equipment">
          <div class="flow">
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
              />
            ))}
            <GhostAdd
              label="Option"
              openPath={`equipment.${options.length}`}
              onAdd={() => patch({ equipment: [...options, { items: [] }] })}
            />
          </div>
        </dd>
      </dl>

      <div class="background-body flow">
        <EditText
          label="Description"
          path="description"
          prose
          value={draft.description ?? ''}
          placeholder="Background description"
          onChange={(description) => onChange({ ...draft, description: description || undefined })}
        />
      </div>
    </StatBlock>
  );
}
