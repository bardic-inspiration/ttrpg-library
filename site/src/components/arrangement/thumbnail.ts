// A ref's small form in a part (docs/site.md#parts), as Media takes it: a map's diagram, its
// zone marked when the ref names one, or an entry's art. A target with neither has no small form.
import { thumbnailDiagram } from '../../../../lib/diagram';
import { entryKey } from '../../../../scripts/validate/refs';
import type { ArrangementContext } from '../../lib/arrangement';
import type { LoadedEntry } from '../../lib/library';
import { url } from '../../lib/url';

export function thumbnail({ entry }: LoadedEntry, context: Pick<ArrangementContext, 'diagram'>, zone?: string): { diagram: string } | { src: string } | undefined {
  const zones = (entry.stats as { zones?: { id: string }[] }).zones;
  if (zones) return { diagram: thumbnailDiagram(context.diagram(entryKey(entry)), zones.map((z) => z.id), entry.name, zone) };
  return entry.image ? { src: url(entry.image) } : undefined;
}
