// A class, subclass, or species drawn in the browser (docs/site/create.md#fork-and-compare): its page template is built
// only by the site's build, so these are that page's lines, tables, and texts, from the entry and the components it owns
// alone. Links read as names, and tables are drawn.
import { deriveClassLinked } from '#rulesets/dnd-5e-2024/classes.ts';
import type { LinkedEntry } from '#rulesets/module.ts';
import type { ClassFeatureStats, ClassOptionStats, ClassStats, DerivedClass, SpeciesStats, SubclassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { OPTION_REPEATABLE, classLines, classWords, featureHeading, featuresTable, optionLines, subclassHeading, subclassLevelsNote } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { speciesIntro, speciesLines } from '#site/rulesets/dnd-5e-2024/lib/species.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { renderInlineMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import { present } from '#site/lib/entries/display.ts';
import Facts from '#site/components/shared/Facts.tsx';
import Heading from './parts/Heading.tsx';
import RulesTextBody from './parts/RulesTextBody.tsx';
import StatBlock from './parts/StatBlock.tsx';
import StatBlockHeader from './parts/StatBlockHeader.tsx';

export const PAGE_TEMPLATES = ['class-page', 'subclass-page', 'species-page'] as const;
export type PageTemplate = (typeof PAGE_TEMPLATES)[number];
export const isPageTemplate = (template: string): template is PageTemplate => (PAGE_TEMPLATES as readonly string[]).includes(template);

interface Props {
  template: PageTemplate;
  entry: Entry;
  components: readonly Entry[];
  derived: Record<string, unknown>;
  refs: TextRefs;
  level?: number;
}

const keyOf = (e: Entry): string => `${e.type}/${e.id}`;

/** What `read` gives, or nothing: a draft or a submission's snapshot may lack the stats a line or table reads, and the rest still draws. */
function safely<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** One component under its heading: a feature's levels and name, or an option's prerequisite and cost. */
function Component({ part, refs, level }: { part: Entry; refs: TextRefs; level: number }) {
  const stats = (part.stats ?? {}) as Partial<ClassFeatureStats & ClassOptionStats>;
  const heading = part.type === 'class-feature' && stats.levels?.length ? featureHeading(part.name, stats as ClassFeatureStats) : part.name;
  return (
    <section class="flow">
      <Heading level={level} class="statblock-heading">{heading}</Heading>
      {part.type === 'class-option' && optionLines(stats as ClassOptionStats).map((line) => <p dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(line, refs) }} />)}
      {present(stats.text) && <RulesTextBody text={stats.text!} refs={refs} />}
      {present(stats.repeatable) && <RulesTextBody label={OPTION_REPEATABLE} text={stats.repeatable!} refs={refs} />}
    </section>
  );
}

/** A class's Core Traits, what its Features table reads from its own features, and its multiclassing bullets. */
function ClassTraits({ entry, components, derived, refs, level }: Omit<Props, 'template'> & { level: number }) {
  const s = entry.stats as ClassStats;
  const byKey = new Map<string, LinkedEntry>(components.map((c) => [keyOf(c), c]));
  // The table's title is bold markdown, which a draft with no name yet would leave as bare stars.
  const called = entry.name || 'Class';
  const table = safely(() => featuresTable(called, s, { ...(derived as unknown as DerivedClass), ...deriveClassLinked(entry.id, s, { entries: [], resolve: (key) => byKey.get(key) }) }));
  const words = classWords(entry.name);
  return (
    <>
      <Facts lines={safely(() => classLines(entry.name, s, refs.names)) ?? []} refs={refs} />
      {present(s.subclassLevels) && <p>{subclassLevelsNote(s.subclassLevels)}</p>}
      {table && <RulesTextBody class="class-table" text={table} refs={refs} />}
      {present(s.multiclass) && (
        <section class="flow">
          <Heading level={level} class="statblock-heading">{words.multiclassSection}</Heading>
          <RulesTextBody text={s.multiclass} refs={refs} />
        </section>
      )}
      {s.spells && <Facts lines={[{ label: words.spellList, value: s.spells.map(({ ref }) => `{ref:${ref}}`).join(', '), markdown: true }]} refs={refs} />}
    </>
  );
}

export default function PageEntry({ template, entry, components, derived, refs, level = 2 }: Props) {
  const below = level + 1;
  const byKey = new Map(components.map((c) => [keyOf(c), c]));
  const lists = template === 'class-page' ? ((entry.stats as ClassStats).optionLists ?? []) : [];
  const options = new Set(lists.flatMap((list) => list.options.map(({ ref }) => ref)));
  const rest = components.filter((c) => !options.has(keyOf(c)));
  const type = template.slice(0, -'-page'.length);
  const subclass = entry.stats as SubclassStats;
  const species = entry.stats as SpeciesStats;
  const parent = refs.names.get(subclass.class?.ref ?? '');
  return (
    <StatBlock name={`${entry.name} ${type}`} type={type} mode="screen">
      {template === 'class-page' && <StatBlockHeader name={entry.name} subtitle="Class" level={level} />}
      {template === 'subclass-page' && (
        <>
          <StatBlockHeader name={parent ? subclassHeading(parent, entry.name) : entry.name || 'Subclass'} subtitle={subclass.tagline ?? ''} level={level} />
          {present(subclass.text) && <RulesTextBody text={subclass.text} refs={refs} />}
        </>
      )}
      {template === 'species-page' && (
        <>
          <StatBlockHeader name={entry.name} subtitle="Species" level={level} />
          <Facts lines={safely(() => speciesLines(species)) ?? []} />
          <p dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(speciesIntro(entry.name, species), refs) }} />
        </>
      )}
      {present(entry.description) && <RulesTextBody text={entry.description!} refs={refs} />}
      {template === 'class-page' && <ClassTraits entry={entry} components={components} derived={derived} refs={refs} level={below} />}
      {rest.map((part) => (
        <Component key={keyOf(part)} part={part} refs={refs} level={below} />
      ))}
      {lists.map((list) => (
        <section class="flow">
          <Heading level={below} class="statblock-heading">{list.name}</Heading>
          {present(list.text) && <RulesTextBody text={list.text} refs={refs} />}
          {list.options.map(({ ref }) => byKey.get(ref)).map((part) => part && <Component key={keyOf(part)} part={part} refs={refs} level={below + 1} />)}
        </section>
      ))}
    </StatBlock>
  );
}
