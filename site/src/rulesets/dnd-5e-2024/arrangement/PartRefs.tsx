// The refs of a part (docs/site/templates.md#parts), as ref rows: each its line, the count and the
// name linked, after the target's small form when it shows as a thumbnail. A card shows after the
// part (PartCards), and so does a thumbnail where the part shows the Library's cards. Rendered
// statically from Astro, and inside a DataTable cell. A loot line, which runs on in a sentence,
// takes `RefInline`.
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import { libraryCard, type ArrangementContext, type PartRefView } from '../lib/arrangement.ts';
import EntryRow, { RowList } from '#site/components/shared/EntryRow.tsx';
import Media from '#site/components/shared/Media.tsx';
import { thumbnail } from './thumbnail.ts';
import './arrangement.css';

function parts(view: PartRefView, context: ArrangementContext) {
  const loaded = view.show === 'thumbnail' && !libraryCard(view, context) ? context.shown.get(view.entry) : undefined;
  const thumb = loaded && thumbnail(loaded, context, view.zone);
  return {
    html: renderInlineMarkdown(view.line, context.refs),
    media: loaded && thumb ? <Media variant="thumbnail" decorative name={loaded.entry.name} {...thumb} /> : undefined,
  };
}

/** The ref rows of a part, one list. */
export default function PartRefs({ views, context }: { views: PartRefView[]; context: ArrangementContext }) {
  return (
    <RowList variant="ref">
      {views.map((view, i) => (
        <EntryRow key={i} variant="ref" {...parts(view, context)} />
      ))}
    </RowList>
  );
}

/** One ref inside running text. */
export function RefInline({ view, context }: { view: PartRefView; context: ArrangementContext }) {
  const { html, media } = parts(view, context);
  return (
    <span class="part-ref">
      {media}
      <span dangerouslySetInnerHTML={{ __html: html }} />
    </span>
  );
}
