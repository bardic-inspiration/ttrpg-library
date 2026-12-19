// Structured editor for Modifiers, Grants, and Training values of common.schema.json
// (docs/site/create.md#page-forms), used in the margin's Rules data panel or inside an editor card.
import Button from '#site/components/shared/Button.tsx';
import { ToggleChip } from './Chips.tsx';
import EditText from './EditText.tsx';
import GhostAdd from './GhostAdd.tsx';
import ListPick from './ListPick.tsx';
import Scrub from './Scrub.tsx';

export type ModifierRow = Record<string, unknown> & { kind: string };
export type GrantRow = Record<string, unknown> & { kind: string };

export interface TrainingData {
  weapons?: { group: 'simple-weapons' | 'martial-weapons'; properties?: string[] }[];
  armor?: ('light-armor' | 'medium-armor' | 'heavy-armor' | 'shields')[];
}

export type RulesDataEditorProps =
  | {
      kind: 'modifiers';
      label?: string;
      path?: string;
      value: readonly ModifierRow[] | undefined;
      onChange: (next: ModifierRow[] | undefined) => void;
    }
  | {
      kind: 'grants';
      label?: string;
      path?: string;
      value: readonly GrantRow[] | undefined;
      onChange: (next: GrantRow[] | undefined) => void;
    }
  | {
      kind: 'training';
      label?: string;
      path?: string;
      value: TrainingData | undefined;
      onChange: (next: TrainingData | undefined) => void;
    };

const MODIFIER_KINDS = [
  'ac-bonus',
  'ac-formula',
  'ability-bonus',
  'save-proficiency',
  'save-bonus',
  'skill-proficiency',
  'tool-proficiency',
  'language',
  'skill-floor',
  'initiative-bonus',
  'speed-bonus',
  'speed-mode',
  'hp-per-level',
  'attack-ability',
  'attack-bonus',
  'damage-bonus',
  'damage-die',
] as const;

const GRANT_KINDS = ['feat', 'skills', 'expertise', 'tools', 'languages', 'options', 'spells', 'choice', 'spell-lists'] as const;

const ARMOR_GROUPS = [
  { id: 'light-armor', label: 'Light armor' },
  { id: 'medium-armor', label: 'Medium armor' },
  { id: 'heavy-armor', label: 'Heavy armor' },
  { id: 'shields', label: 'Shields' },
] as const;

const WEAPON_GROUPS = [
  { value: 'simple-weapons', label: 'Simple weapons' },
  { value: 'martial-weapons', label: 'Martial weapons' },
] as const;

export default function RulesDataEditor(props: RulesDataEditorProps) {
  if (props.kind === 'training') {
    const training = props.value ?? {};
    const armor = training.armor ?? [];
    const weapons = training.weapons ?? [];

    const emit = (nextArmor: TrainingData['armor'], nextWeapons: TrainingData['weapons']) => {
      const out: TrainingData = {};
      if (nextArmor && nextArmor.length > 0) out.armor = nextArmor;
      if (nextWeapons && nextWeapons.length > 0) out.weapons = nextWeapons;
      props.onChange(Object.keys(out).length > 0 ? out : undefined);
    };

    return (
      <div class="page-rules-data" role="group" aria-label={props.label ?? 'Training'} data-control-path={props.path}>
        <div class="page-rules-data__row">
          <span class="page-rules-data__label">Armor</span>
          <div class="page-rules-data__chips">
            {ARMOR_GROUPS.map((group) => (
              <ToggleChip
                key={group.id}
                label={group.label}
                value={armor.includes(group.id)}
                onChange={(pressed) => {
                  const next = pressed ? [...armor, group.id] : armor.filter((a) => a !== group.id);
                  emit(next, weapons);
                }}
              />
            ))}
          </div>
        </div>
        {weapons.map((weapon, index) => (
          <div class="page-rules-data__row" key={index}>
            <ListPick
              label={`Weapon group ${index + 1}`}
              value={weapon.group}
              options={WEAPON_GROUPS}
              onChange={(group) => {
                const next = weapons.map((w, i) => (i === index ? { ...w, group: group as 'simple-weapons' | 'martial-weapons' } : w));
                emit(armor, next);
              }}
            />
            <Button
              variant="ghost"
              label={`Remove weapon group ${index + 1}`}
              onClick={() => emit(armor, weapons.filter((_, i) => i !== index))}
            >
              ×
            </Button>
          </div>
        ))}
        <GhostAdd label="Weapon group" onAdd={() => emit(armor, [...weapons, { group: 'simple-weapons' }])} />
      </div>
    );
  }

  if (props.kind === 'modifiers') {
    const rows = props.value ?? [];
    const emit = (next: ModifierRow[]) => props.onChange(next.length > 0 ? next : undefined);

    return (
      <div class="page-rules-data" role="group" aria-label={props.label ?? 'Modifiers'} data-control-path={props.path}>
        {rows.map((row, index) => (
          <div class="page-rules-data__row" key={index}>
            <ListPick
              label={`Modifier ${index + 1} kind`}
              value={row.kind}
              options={MODIFIER_KINDS}
              onChange={(kind) => emit(rows.map((r, i) => (i === index ? { ...r, kind } : r)))}
            />
            {typeof row.value === 'number' && (
              <Scrub
                label={`Modifier ${index + 1} value`}
                value={row.value}
                onChange={(value) => emit(rows.map((r, i) => (i === index ? { ...r, value } : r)))}
              />
            )}
            <Button
              variant="ghost"
              label={`Remove modifier ${index + 1}`}
              onClick={() => emit(rows.filter((_, i) => i !== index))}
            >
              ×
            </Button>
          </div>
        ))}
        <GhostAdd label="Modifier" onAdd={() => emit([...rows, { kind: 'ac-bonus', value: 1 }])} />
      </div>
    );
  }

  const rows = props.value ?? [];
  const emit = (next: GrantRow[]) => props.onChange(next.length > 0 ? next : undefined);

  return (
    <div class="page-rules-data" role="group" aria-label={props.label ?? 'Grants'} data-control-path={props.path}>
      {rows.map((row, index) => (
        <div class="page-rules-data__row" key={index}>
          <ListPick
            label={`Grant ${index + 1} kind`}
            value={row.kind}
            options={GRANT_KINDS}
            onChange={(kind) => emit(rows.map((r, i) => (i === index ? { ...r, kind } : r)))}
          />
          {typeof row.count === 'number' && (
            <Scrub
              label={`Grant ${index + 1} count`}
              value={row.count}
              min={1}
              onChange={(count) => emit(rows.map((r, i) => (i === index ? { ...r, count } : r)))}
            />
          )}
          {typeof row.list === 'string' && (
            <EditText
              label={`Grant ${index + 1} list`}
              value={row.list}
              onChange={(list) => emit(rows.map((r, i) => (i === index ? { ...r, list: list ?? '' } : r)))}
            />
          )}
          <Button
            variant="ghost"
            label={`Remove grant ${index + 1}`}
            onClick={() => emit(rows.filter((_, i) => i !== index))}
          >
            ×
          </Button>
        </div>
      ))}
      <GhostAdd label="Grant" onAdd={() => emit([...rows, { kind: 'skills', count: 1 }])} />
    </div>
  );
}
