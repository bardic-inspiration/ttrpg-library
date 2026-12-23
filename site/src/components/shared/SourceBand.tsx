// The source band (docs/site/components.md#component-reference "Source band"): a tinted band, bordered in a
// mid tint, that says whose an entry is, the official green or the homebrew brown, with a solid
// status tag, the source's name in bold ink, and "by <author>", linking to the source's page. It
// sizes to its content and wraps inside its column. `credit` says the same without the band, in a
// hero's corner.
import type { SourceBandData } from '#site/lib/shared/source-band.ts';
import Tag, { statusLabel } from './Tag.tsx';
import './shared.css';

/** `band` stands on its own ground; `credit` reads on the hero it's in. */
export type SourceBandLayout = 'band' | 'credit';

export const sourceBandClass = (official: boolean, layout: SourceBandLayout = 'band') =>
  layout === 'credit' ? 'source-credit' : `source-band source-band--${official ? 'official' : 'homebrew'}`;

export { statusLabel };

export interface SourceBandProps {
  band: SourceBandData;
  /** The band's link: its source page's path under the site base, resolved. */
  href: string;
  layout?: SourceBandLayout;
}

export default function SourceBand({ band, href, layout }: SourceBandProps) {
  return (
    <a class={sourceBandClass(band.official, layout)} href={href}>
      <Tag official={band.official} solid />
      <span class="source-band__name">{band.name}</span>
      <span class="source-band__by">by {band.author}</span>
    </a>
  );
}
