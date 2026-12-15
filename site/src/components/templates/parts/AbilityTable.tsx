// The six ability scores with modifiers and saves (docs/rulesets/dnd-5e-2024.md#creatures, docs/site/templates.md#templates).
// Every number arrives formatted from the derived values. On screen they render as a strip of six
// boxes (three across in two-column creature mode and on narrow sheets), marking proficient saves;
// print and capture keep the ability table. The `skills` layout, a character's on screen, lists each
// ability's skills in its box, proficiency in bold with a filled dot and Expertise ringed, under a
// one-line legend.
import type { TemplateMode } from '#site/lib/entries/template.ts';
import DataTable, { type AbilityRow } from '#site/components/shared/DataTable.tsx';
import './parts.css';

interface Props {
  rows: AbilityRow[];
  mode?: TemplateMode;
  layout?: 'strip' | 'skills';
}

export default function AbilityTable({ rows, mode = 'screen', layout = 'strip' }: Props) {
  const skills = layout === 'skills' && mode === 'screen';
  const expertise = rows.some((row) => row.skills?.some((s) => s.proficiency === 'expertise'));
  return (
    <>
      <DataTable layout="ability-strip" rows={rows} mode={mode} skills={skills} />
      {skills && (
        <p class="ability-legend" aria-hidden="true">
          <span class="ability-legend__item" data-proficiency="proficient">
            <span class="ability-strip__pip" />
            <strong>Proficient skill</strong>
          </span>
          {expertise && (
            <span class="ability-legend__item" data-proficiency="expertise">
              <span class="ability-strip__pip" />
              <strong>Expertise</strong>
            </span>
          )}
          <span class="ability-legend__item">
            <span class="ability-legend__save">Save</span>Proficient saving throw
          </span>
        </p>
      )}
    </>
  );
}
