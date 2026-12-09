// One ref object in a kit part (docs/site.md#kit-parts): its line, the count and the name linked,
// after the target's small form when it shows as a thumbnail. A card shows after the part (KitCards),
// and so does a thumbnail where the part shows the Library's cards. Rendered statically from Astro,
// and inside a DataTable cell.
import { renderInlineMarkdown } from '../../lib/markdown';
import { libraryCard, type KitContext, type KitRefView } from '../../lib/kit';
import Media from '../shared/Media.tsx';
import { thumbnail } from './thumbnail';
import './kit.css';

export default function KitRef({ view, kit }: { view: KitRefView; kit: KitContext }) {
  const loaded = view.show === 'thumbnail' && !libraryCard(view, kit) ? kit.shown.get(view.entry) : undefined;
  const thumb = loaded && thumbnail(loaded, kit, view.zone);
  return (
    <span class="kit-ref">
      {loaded && thumb && <Media variant="thumbnail" decorative name={loaded.entry.name} {...thumb} />}
      <span dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(view.line, kit.refs) }} />
    </span>
  );
}
