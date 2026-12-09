// The refs of a kit part (docs/site.md#kit-parts), as ref rows: each its line, the count and the
// name linked, after the target's small form when it shows as a thumbnail. A card shows after the
// part (KitCards), and so does a thumbnail where the part shows the Library's cards. Rendered
// statically from Astro, and inside a DataTable cell. A loot line, which runs on in a sentence,
// takes `RefInline`.
import { renderInlineMarkdown } from '../../lib/markdown';
import { libraryCard, type KitContext, type KitRefView } from '../../lib/kit';
import EntryRow, { RowList } from '../shared/EntryRow.tsx';
import Media from '../shared/Media.tsx';
import { thumbnail } from './thumbnail';
import './kit.css';

function parts(view: KitRefView, kit: KitContext) {
  const loaded = view.show === 'thumbnail' && !libraryCard(view, kit) ? kit.shown.get(view.entry) : undefined;
  const thumb = loaded && thumbnail(loaded, kit, view.zone);
  return {
    html: renderInlineMarkdown(view.line, kit.refs),
    media: loaded && thumb ? <Media variant="thumbnail" decorative name={loaded.entry.name} {...thumb} /> : undefined,
  };
}

/** The ref rows of a part, one list. */
export default function KitRefs({ views, kit }: { views: KitRefView[]; kit: KitContext }) {
  return (
    <RowList variant="ref">
      {views.map((view, i) => (
        <EntryRow key={i} variant="ref" {...parts(view, kit)} />
      ))}
    </RowList>
  );
}

/** One ref inside running text. */
export function RefInline({ view, kit }: { view: KitRefView; kit: KitContext }) {
  const { html, media } = parts(view, kit);
  return (
    <span class="kit-ref">
      {media}
      <span dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}
