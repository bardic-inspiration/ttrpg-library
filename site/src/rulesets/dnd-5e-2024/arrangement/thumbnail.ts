// A ref's small form in a part (docs/site/templates.md#parts), as Media takes it: a map's diagram, its
// zone marked when the ref names one, or an entry's art. A target with neither has no small form.
import { thumbnailDiagram } from '#lib/diagram/markup.ts';
import { entryKey } from '#lib/refs.ts';
import type { ArrangementContext } from '../lib/arrangement.ts';
import type { LoadedEntry } from '#site/lib/data/library.ts';
import { url } from '#site/lib/url.ts';

export function thumbnail({ entry }: LoadedEntry, context: Pick<ArrangementContext, 'diagram'>, zone?: string): { diagram: string } | { src: string } | undefined {
  const zones = (entry.stats as { zones?: { id: string }[] }).zones;
  if (zones) return { diagram: thumbnailDiagram(context.diagram(entryKey(entry)), zones.map((z) => z.id), entry.name, zone) };
  return entry.image ? { src: url(entry.image) } : undefined;
}
