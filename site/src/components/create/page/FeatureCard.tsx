// The editor card's fields for one class feature (docs/site/create.md#the-subclass-form): its name, its levels
// (each a level Scrub with an optional note, kept ascending), its text, and its modifiers and grants.
// The subclass form edits its features with it, and the class form reuses it.
import type { FeatureLevel } from '#rulesets/dnd-5e-2024/types.ts';
import { featureLabel, levelNumber, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import { MAX_LEVEL } from '#site/rulesets/dnd-5e-2024/lib/party.ts';
import EditText from './EditText.tsx';
import { Field, Fields, RemoveButton } from './Field.tsx';
import GhostAdd from './GhostAdd.tsx';
import RulesDataEditor, { RulesNote, type GrantRow, type ModifierRow } from './RulesDataEditor.tsx';
import Scrub from './Scrub.tsx';

export interface FeatureCardProps {
  /** The feature's card path, such as `features.2`; its controls are `<path>.name`, `<path>.levels.<n>`, and so on. */
  path: string;
  feature: ClassFeatureDraft;
  /** The levels a feature may be gained at, such as a subclass's from its class; any level when not given. */
  allowed?: readonly number[];
  onChange: (next: ClassFeatureDraft) => void;
}

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);

/** A level with its note, or the bare number when the note is empty. */
const withNote = (level: number, note: string | undefined): FeatureLevel => (note ? { level, note } : level);

const FEATURE_PARTS = ['name', 'levels', 'text', 'modifiers', 'grants'] as const;

/**
 * The control paths inside a feature's card, for problem-link routing: its own fields, and `feature:<name>` with each part,
 * which a form's `controlOf` returns for a problem the checks report against the component by its name.
 */
export const featureControls = (path: string, feature: ClassFeatureDraft | undefined, index: number): string[] => {
  const own = [...FEATURE_PARTS.map((part) => `${path}.${part}`), ...(feature?.stats.levels ?? []).map((_, i) => `${path}.levels.${i}`)];
  const label = featureLabel(feature, index);
  return [...own, `feature:${label}`, ...FEATURE_PARTS.map((part) => `feature:${label}.${part}`)];
};

/** The `feature:<name>.<part>` control a problem reported against a class-feature component concerns, for a form's `controlOf`. */
export function featureControlOf(message: string): string | undefined {
  const field = /^([^:]+): (?:name|stats\.(levels|text|modifiers|grants))\b/.exec(message);
  if (field) return `feature:${field[1]!.trim()}.${field[2] ?? 'name'}`;
  const any = /^([^:]+): /.exec(message);
  if (any && !any[1]!.startsWith('stats')) return `feature:${any[1]!.trim()}`;
  return undefined;
}

/** A feature's or a species trait's modifiers and grants in its card; a list left with no rows is taken out of its stats. */
export function PartRules<T extends { modifiers?: unknown; grants?: unknown }>({ path, stats, onChange }: { path: string; stats: T; onChange: (next: T) => void }) {
  const setRules = (key: 'modifiers' | 'grants', rows: unknown[] | undefined) => {
    const next = { ...stats };
    if (rows && rows.length > 0) next[key] = rows;
    else delete next[key];
    onChange(next);
  };

  return (
    <>
      <RulesNote />
      <Field label="Modifiers" stacked>
        <RulesDataEditor kind="modifiers" label="Modifiers" path={`${path}.modifiers`} value={stats.modifiers as ModifierRow[] | undefined} onChange={(rows) => setRules('modifiers', rows)} />
      </Field>
      <Field label="Grants" stacked>
        <RulesDataEditor kind="grants" label="Grants" path={`${path}.grants`} value={stats.grants as GrantRow[] | undefined} onChange={(rows) => setRules('grants', rows)} />
      </Field>
    </>
  );
}

export default function FeatureCard({ path, feature, allowed, onChange }: FeatureCardProps) {
  const levels = feature.stats.levels ?? [];
  const setStats = (part: Partial<ClassFeatureDraft['stats']>) => onChange({ ...feature, stats: { ...feature.stats, ...part } });
  const setLevels = (next: FeatureLevel[]) => setStats({ levels: next });
  const updateLevel = (index: number, level: number, note: string | undefined) =>
    setLevels(levels.map((item, i) => (i === index ? withNote(level, note) : item)));
  const last = levels.length > 0 ? levelNumber(levels[levels.length - 1]!) : 0;
  const open = allowed ?? LEVELS;
  const following = open.find((level) => level > last);

  return (
    <Fields class="page-feature-card">
      <Field label="Name">
        <EditText label="Feature name" path={`${path}.name`} value={feature.name} placeholder="Feature name" onChange={(name) => onChange({ ...feature, name: name ?? '' })} />
      </Field>
      <Field label={levels.length > 1 ? 'Levels' : 'Level'}>
        <div class="page-feature-card__levels" role="group" aria-label="Levels" data-control-path={`${path}.levels`}>
          {levels.map((item, index) => {
            const level = levelNumber(item);
            const note = typeof item === 'number' ? undefined : item.note;
            const prev = index > 0 ? levelNumber(levels[index - 1]!) : 0;
            const next = index + 1 < levels.length ? levelNumber(levels[index + 1]!) : MAX_LEVEL + 1;
            return (
              <span key={index} class="page-feature-card__level">
                <Scrub
                  label={index === 0 ? 'Level' : `Repeat level ${index}`}
                  path={`${path}.levels.${index}`}
                  value={level}
                  // A level outside the allowed ones, from before they changed, stays until it's moved.
                  steps={[...new Set([...open, level])].filter((each) => each === level || (each > prev && each < next)).sort((a, b) => a - b)}
                  onChange={(value) => updateLevel(index, value, note)}
                />
                <EditText
                  label={index === 0 ? 'Level note' : `Repeat level ${index} note`}
                  path={`${path}.levels.${index}.note`}
                  value={note}
                  placeholder="note"
                  onChange={(value) => updateLevel(index, level, value)}
                />
                {index > 0 && <RemoveButton label={`Remove repeat level ${index}`} onClick={() => setLevels(levels.filter((_, i) => i !== index))} />}
              </span>
            );
          })}
          {following !== undefined && <GhostAdd label="Level" onAdd={() => setLevels([...levels, following])} />}
        </div>
      </Field>
      <EditText label="Text" path={`${path}.text`} value={feature.stats.text} prose="rules" onChange={(text) => setStats({ text: text ?? '' })} />
      <PartRules path={path} stats={feature.stats} onChange={(stats) => onChange({ ...feature, stats })} />
    </Fields>
  );
}
