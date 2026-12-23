// The species create form's sheet (docs/site/create.md#the-species-form):
// Creature Type, Size (1 or 2 with heights), Speed, intro line, and special traits edited as species-trait components.
import { slug } from '#lib/check/names.ts';
import type { Grant, Modifier, Size, SpeciesStats } from '#rulesets/dnd-5e-2024/types.ts';
import Facts from '#site/components/shared/Facts.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import { Field, Fields, RemoveButton } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RangeField from '#site/components/create/page/RangeField.tsx';
import RulesDataEditor, { type GrantRow, type ModifierRow } from '#site/components/create/page/RulesDataEditor.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import PrintedText from '#site/components/create/page/PrintedText.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { componentId, partLabel } from '#site/lib/create/components.ts';
import { speciesIntro } from '#site/rulesets/dnd-5e-2024/lib/species.ts';
import { blankSpecies, blankTrait, type SpeciesTraitDraft } from './species.ts';
import type { PageProps } from './types.ts';

const CREATURE_TYPES: { value: string; label: string }[] = [
  { value: 'aberration', label: 'Aberration' },
  { value: 'beast', label: 'Beast' },
  { value: 'celestial', label: 'Celestial' },
  { value: 'construct', label: 'Construct' },
  { value: 'dragon', label: 'Dragon' },
  { value: 'elemental', label: 'Elemental' },
  { value: 'fey', label: 'Fey' },
  { value: 'fiend', label: 'Fiend' },
  { value: 'giant', label: 'Giant' },
  { value: 'humanoid', label: 'Humanoid' },
  { value: 'monstrosity', label: 'Monstrosity' },
  { value: 'ooze', label: 'Ooze' },
  { value: 'plant', label: 'Plant' },
  { value: 'undead', label: 'Undead' },
];

const SIZES: { value: Size; label: string }[] = [
  { value: 'tiny', label: 'Tiny' },
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
  { value: 'huge', label: 'Huge' },
  { value: 'gargantuan', label: 'Gargantuan' },
];

/** A height as the SRD prints it, read into its least and most. */
const HEIGHT = /^about (\d+)(?:–(\d+))? feet tall$/;
const heightText = (least: number, most: number | undefined) => `about ${least}${most === undefined ? '' : `–${most}`} feet tall`;

/** The height a size starts with. */
const HEIGHTS: Record<Size, string> = {
  tiny: 'about 1–2 feet tall',
  small: 'about 3–4 feet tall',
  medium: 'about 4–7 feet tall',
  large: 'about 8–12 feet tall',
  huge: 'about 16–25 feet tall',
  gargantuan: 'about 32–40 feet tall',
};

/** A size's height: a range in feet, or as typed when it's worded some other way. */
function HeightField({ label, path, value, size, onChange }: { label: string; path: string; value: string; size: Size; onChange: (height: string) => void }) {
  if (value === '') return <GhostAdd label={label} path={path} onAdd={() => onChange(HEIGHTS[size])} />;
  const read = HEIGHT.exec(value);
  if (!read) return <EditText label={label} wrap path={path} value={value} onChange={(height) => onChange(height ?? '')} />;
  return (
    <span class="page-inline-group">
      about
      <RangeField label={label} path={path} least={Number(read[1])} most={read[2] ? Number(read[2]) : undefined} min={1} max={99} onChange={(least, most) => onChange(heightText(least, most))} />
      feet tall
    </span>
  );
}

export default function SpeciesSheet({ draft, onChange }: PageProps) {
  const stats = (draft.stats ?? blankSpecies()) as SpeciesStats;
  const sizes = stats.sizes?.length ? stats.sizes : [{ size: 'medium' as Size, height: '' }];
  const traits = (draft.components?.['species-trait'] as SpeciesTraitDraft[] | undefined) ?? [];

  const patch = (next: Partial<SpeciesStats>) => onChange({ ...draft, stats: { ...stats, ...next } });

  const setSizes = (next: SpeciesStats['sizes']) => patch({ sizes: next });

  const updateSize = (index: number, part: Partial<SpeciesStats['sizes'][number]>) => {
    setSizes(sizes.map((s, i) => (i === index ? { ...s, ...part } : s)));
  };

  const addSecondSize = () => {
    if (sizes.length >= 2) return;
    const second: Size = sizes[0]?.size === 'small' ? 'medium' : 'small';
    setSizes([...sizes, { size: second, height: HEIGHTS[second] }]);
  };

  const removeSize = (index: number) => {
    if (sizes.length <= 1) return;
    setSizes(sizes.filter((_, i) => i !== index));
  };

  const setTraits = (next: SpeciesTraitDraft[]) => {
    const parentSlug = slug(draft.name) || 'untitled';
    const nextRefs = next.map((t) => ({
      ref: `species-trait/${t.id || componentId(parentSlug, t.name)}`,
    }));
    onChange({
      ...draft,
      stats: { ...stats, traits: nextRefs },
      components: { ...draft.components, 'species-trait': next },
    });
  };

  const defaultIntro = speciesIntro(draft.name || 'Species', { ...stats, intro: undefined });

  return (
    <StatBlock name={`${draft.name || 'Species'} species`} type="species">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Species name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <div class="statblock-header__subtitle">Species</div>
      </header>

      <Facts>
        <>
          <dt>Creature Type</dt>
          <dd>
            <ListPick label="Creature type" path="creatureType" value={stats.creatureType ?? 'humanoid'} options={CREATURE_TYPES} onChange={(creatureType) => patch({ creatureType })} />
          </dd>
        </>
        <>
          <dt>Size</dt>
          <dd data-control-path="sizes">
            <div class="page-rows">
              {sizes.map((entry, index) => (
                <div key={index} class="page-inline-row" data-control-path={`sizes.${index}`}>
                  {index > 0 && <span>or</span>}
                  <ListPick label={sizes.length > 1 ? `Size ${index + 1}` : 'Size'} path={`sizes.${index}.size`} value={entry.size} options={SIZES} onChange={(size) => updateSize(index, { size: size as Size })} />
                  <HeightField
                    label={sizes.length > 1 ? `Height ${index + 1}` : 'Height'}
                    path={`sizes.${index}.height`}
                    value={entry.height}
                    size={entry.size}
                    onChange={(height) => updateSize(index, { height })}
                  />
                  {sizes.length > 1 && <RemoveButton label={`Remove size ${index + 1}`} onClick={() => removeSize(index)} />}
                </div>
              ))}
              {sizes.length < 2 && <GhostAdd label="Second size" onAdd={addSecondSize} />}
            </div>
          </dd>
        </>
        <>
          <dt>Speed</dt>
          <dd>
            <Scrub label="Speed" path="speed" value={stats.speed ?? 30} min={5} step={5} format={(n) => `${n} feet`} onChange={(speed) => patch({ speed })} />
          </dd>
        </>
      </Facts>

      <div class="species-traits flow">
        <p>
          <EditText
            label="Traits intro"
            wrap
            path="intro"
            value={stats.intro}
            placeholder={defaultIntro}
            onChange={(intro) => {
              if (intro) {
                patch({ intro });
              } else {
                const next = { ...stats };
                delete next.intro;
                onChange({ ...draft, stats: next });
              }
            }}
          />
        </p>

        <EntryList
          path="traits"
          label="Special traits"
          noun="trait"
          items={traits}
          onChange={setTraits}
          create={blankTrait}
          controls={(index) => {
            const trait = traits[index];
            const base = [
              `traits.${index}.name`,
              `traits.${index}.text`,
              `traits.${index}.modifiers`,
              `traits.${index}.grants`,
            ];
            const label = trait?.name || partLabel('species-trait', index);
            return [
              ...base,
              `trait:${label}`,
              `trait:${label}.name`,
              `trait:${label}.text`,
              `trait:${label}.modifiers`,
              `trait:${label}.grants`,
            ];
          }}
          summary={(trait, index) => (
            <div class="species-trait">
              {trait.stats.text ? (
                <PrintedText label={trait.name || partLabel('species-trait', index)} text={trait.stats.text} />
              ) : (
                <p>
                  <strong>
                    <em>{trait.name || partLabel('species-trait', index)}.</em>
                  </strong>{' '}
                  <span class="page-placeholder">Describe this trait…</span>
                </p>
              )}
            </div>
          )}
          render={(trait, index, update) => (
            <Fields>
              <Field label="Name">
                <EditText
                  label="Trait name"
                  path={`traits.${index}.name`}
                  value={trait.name}
                  placeholder="Trait name"
                  onChange={(name) => update({ ...trait, name: name ?? '' })}
                />
              </Field>
              <EditText
                label="Text"
                path={`traits.${index}.text`}
                value={trait.stats.text}
                prose
                onChange={(text) => update({ ...trait, stats: { ...trait.stats, text: text ?? '' } })}
              />
              <Field label="Modifiers" stacked>
                <RulesDataEditor
                  kind="modifiers"
                  label="Modifiers"
                  path={`traits.${index}.modifiers`}
                  value={trait.stats.modifiers as ModifierRow[] | undefined}
                  onChange={(modifiers) => {
                    const nextStats = { ...trait.stats };
                    if (modifiers && modifiers.length > 0) {
                      nextStats.modifiers = modifiers as unknown as Modifier[];
                    } else {
                      delete nextStats.modifiers;
                    }
                    update({ ...trait, stats: nextStats });
                  }}
                />
              </Field>
              <Field label="Grants" stacked>
                <RulesDataEditor
                  kind="grants"
                  label="Grants"
                  path={`traits.${index}.grants`}
                  value={trait.stats.grants as GrantRow[] | undefined}
                  onChange={(grants) => {
                    const nextStats = { ...trait.stats };
                    if (grants && grants.length > 0) {
                      nextStats.grants = grants as unknown as Grant[];
                    } else {
                      delete nextStats.grants;
                    }
                    update({ ...trait, stats: nextStats });
                  }}
                />
              </Field>
            </Fields>
          )}
        />
      </div>
    </StatBlock>
  );
}
