// An entry drawn outside its own page, with the components it owns: Compare (docs/site/create.md#fork-and-compare) and the
// submission view (docs/site/user-library.md#reading-a-submission). A class, subclass, or species draws with `PageEntry`;
// any other type draws its stat block, with each component as a generic block of its own.
import { STAT_BLOCK_CONFIGS, type StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import type { Entry } from '#site/lib/data/library.ts';
import PageEntry, { isPageTemplate } from './PageEntry.tsx';
import StatBlockView, { type StatBlockViewProps } from './StatBlockView.tsx';

export interface EntryWithPartsProps extends Omit<StatBlockViewProps, 'template' | 'level'> {
  /** The registry's `template` name. */
  template: string;
  components: readonly Entry[];
}

export default function EntryWithParts({ template, components, refs, ...rest }: EntryWithPartsProps) {
  const names = new Map([...refs.names, ...components.map((c): [string, string] => [`${c.type}/${c.id}`, c.name])]);
  const own = { ...refs, names };
  if (isPageTemplate(template)) return <PageEntry template={template} entry={rest.entry} components={components} derived={rest.derived} refs={own} />;
  return (
    <>
      <StatBlockView template={Object.hasOwn(STAT_BLOCK_CONFIGS, template) ? (template as StatBlockName) : 'generic'} refs={own} {...rest} />
      {components.map((part) => (
        <StatBlockView key={`${part.type}/${part.id}`} template="generic" entry={part} derived={{}} refs={own} lookups={rest.lookups} level={3} {...(rest.module && { module: rest.module })} />
      ))}
    </>
  );
}
