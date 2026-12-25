// The subclass create form's sheet (docs/site/create.md#the-subclass-form): the name, the class on the type line, the tagline,
// the intro, the class's level track, and the features as class-feature components, each headed by its level.
import { slug } from '#lib/check/names.ts';
import { linkedLibrary, type LinkedEntry } from '#rulesets/module.ts';
import { deriveSubclassLinked } from '#rulesets/dnd-5e-2024/classes.ts';
import type { SubclassStats } from '#rulesets/dnd-5e-2024/types.ts';
import EditText from '#site/components/create/page/EditText.tsx';
import FeatureList from '#site/components/create/page/FeatureList.tsx';
import LevelTrack, { type LevelTrackCell } from '#site/components/create/page/LevelTrack.tsx';
import ListPick, { type ListPickGroup, type ListPickOption } from '#site/components/create/page/ListPick.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import type { Entry } from '#site/lib/data/library.ts';
import { subclassTrackData } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { blankFeature, featureLabel, featureRefs, firstLevel, levelNumber, type ClassFeatureDraft } from './class-feature.ts';
import { blankSubclass } from './subclass.ts';
import type { PageProps } from './types.ts';

const RULESET = 'dnd-5e-2024';

/** The class's track for the draft's features: the class's levels marked, and each cell opening the first feature at it. */
function trackFor(
  id: string,
  stats: SubclassStats,
  linked: ReadonlyMap<string, Entry> | undefined,
  features: readonly ClassFeatureDraft[],
  open: (index: number) => void,
) {
  if (!linked?.has(stats.class.ref)) return undefined;
  const { parent } = deriveSubclassLinked(id, stats, linkedLibrary([...linked.values()] as LinkedEntry[]));
  if (!parent) return undefined;
  const levelled = features.flatMap((f, index) => (f.stats.levels?.length ? [{ id: String(index), name: featureLabel(f, index), stats: f.stats }] : []));
  const track = subclassTrackData(parent, levelled, RULESET);
  const firstAt = new Map<number, number>();
  features.forEach((f, index) => {
    for (const level of f.stats.levels ?? []) if (!firstAt.has(levelNumber(level))) firstAt.set(levelNumber(level), index);
  });
  const allowed = new Set(parent.subclassLevels);
  const cells: LevelTrackCell[] = track.cells.map((cell) => {
    const index = firstAt.get(cell.level);
    const stray = index !== undefined && !allowed.has(cell.level);
    return {
      level: cell.level,
      kind: cell.kind,
      ...(cell.label && { label: cell.label }),
      ...(stray && { stray, label: `Level ${cell.level}: ${featureLabel(features[index], index)}` }),
      ...(index !== undefined && { onSelect: () => open(index) }),
    };
  });
  return { title: track.title, cells, labels: track.labels, subclassLevels: parent.subclassLevels };
}

export default function SubclassSheet({ draft, onChange, library = [], mine = [], linked, focus }: PageProps) {
  const stats = { ...blankSubclass(), ...(draft.stats as Partial<SubclassStats>) } as SubclassStats;
  const features = (draft.components?.['class-feature'] as ClassFeatureDraft[] | undefined) ?? [];
  const parentSlug = slug(draft.name) || 'untitled';

  const patch = (next: Partial<SubclassStats>) => onChange({ ...draft, stats: { ...stats, ...next } });
  const setFeatures = (next: ClassFeatureDraft[]) =>
    onChange({
      ...draft,
      stats: { ...stats, features: featureRefs(next, parentSlug) },
      components: { ...draft.components, 'class-feature': next },
    });

  const byName = (a: ListPickOption, b: ListPickOption) => a.label.localeCompare(b.label);
  const classes: ListPickOption[] = library
    .filter((record) => record.type === 'class')
    .map((record) => ({ value: `class/${record.id}`, label: record.name }))
    .sort(byName);
  // A class's id is fixed at its first save, so a draft can't be named yet.
  const own: ListPickOption[] = mine
    .filter((record) => record.type === 'class')
    .map((record) => ({ value: `class/${record.id}`, label: record.saved ? record.name : `${record.name} (save it first)`, disabled: !record.saved }))
    .sort(byName);
  const known = [...classes, ...own];
  if (stats.class.ref && !known.some((option) => option.value === stats.class.ref)) {
    classes.push({ value: stats.class.ref, label: stats.class.ref.slice('class/'.length) });
  }
  const choices: (ListPickOption | ListPickGroup)[] = own.length > 0 ? [{ group: 'Your library', options: own }, { group: 'Library', options: classes }] : classes;

  // Until its class loads, a feature can take any level.
  const track = trackFor(parentSlug, stats, linked, features, (index) => focus(`features.${index}`));

  /** The class's first subclass level without a feature yet, if there is one. */
  const taken = new Set(features.flatMap((f) => (f.stats.levels ?? []).map(levelNumber)));
  const emptyLevel = track?.subclassLevels.find((level) => !taken.has(level));
  /** A new feature's level: the empty one, else the last feature's. */
  const nextLevel = (): number => {
    return emptyLevel ?? (features.length > 0 ? (firstLevel(features[features.length - 1]!) ?? 3) : (track?.subclassLevels[0] ?? 3));
  };

  return (
    <StatBlock name={`${draft.name || 'Subclass'} subclass`} type="subclass">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            name
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Subclass name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <div class="statblock-header__subtitle">
          <ListPick
            label="Class"
            path="class"
            value={stats.class.ref}
            options={choices}
            {...(!stats.class.ref && { placeholder: 'Choose a class' })}
            onChange={(ref) => patch({ class: { ref } })}
          />{' '}
          Subclass
        </div>
      </header>

      <p class="statblock-header__subtitle">
        <EditText label="Tagline" wrap path="tagline" value={stats.tagline} placeholder="Tagline" onChange={(tagline) => patch({ tagline: tagline ?? '' })} />
      </p>

      <EditText label="Intro" path="text" value={stats.text} prose="lore" onChange={(text) => patch({ text: text ?? '' })} />

      {track && <LevelTrack title={track.title} cells={track.cells} labels={track.labels} openAt={emptyLevel} />}

      <FeatureList features={features} onChange={setFeatures} create={() => blankFeature(nextLevel())} {...(track?.subclassLevels.length && { allowed: track.subclassLevels })} />
    </StatBlock>
  );
}
