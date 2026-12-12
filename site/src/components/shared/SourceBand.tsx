// The source band (docs/site/components.md#component-reference "Source band"): a tinted band, bordered in a
// mid tint, that says whose an entry is, the official green or the homebrew brown, with a solid
// status tag, the source's name in bold ink, and "by <author>", linking to the source's page. It
// sizes to its content and wraps inside its column. SourceBand.astro renders the same markup for
// Astro pages.
import type { SourceBandData } from '#site/lib/shared/source-band.ts';
import Tag, { statusLabel } from './Tag.tsx';
import './shared.css';

export const sourceBandClass = (official: boolean) => `source-band source-band--${official ? 'official' : 'homebrew'}`;

export { statusLabel };

export interface SourceBandProps {
  band: SourceBandData;
  /** The band's link: its source page's path under the site base, resolved. */
  href: string;
}

export default function SourceBand({ band, href }: SourceBandProps) {
  return (
    <a class={sourceBandClass(band.official)} href={href}>
      <Tag official={band.official} solid />
      <span class="source-band__name">{band.name}</span>
      <span class="source-band__by">by {band.author}</span>
    </a>
  );
}
