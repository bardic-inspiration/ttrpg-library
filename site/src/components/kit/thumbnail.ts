// A ref's small form in a kit part (docs/site.md#kit-parts), as Media takes it: a map's diagram, its
// zone marked when the ref names one, or an entry's art. A target with neither has no small form.
import { thumbnailDiagram } from '../../../../lib/diagram';
import { entryKey } from '../../../../scripts/validate/refs';
import type { KitContext } from '../../lib/kit';
import type { LoadedEntry } from '../../lib/library';
import { url } from '../../lib/url';

export function thumbnail({ entry }: LoadedEntry, kit: Pick<KitContext, 'diagram'>, zone?: string): { diagram: string } | { src: string } | undefined {
  const zones = (entry.stats as { zones?: { id: string }[] }).zones;
  if (zones) return { diagram: thumbnailDiagram(kit.diagram(entryKey(entry)), zones.map((z) => z.id), entry.name, zone) };
  return entry.image ? { src: url(entry.image) } : undefined;
}
