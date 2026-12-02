// The source band (docs/styling.md#shared-components "Source band"): a tinted band that says whose
// an entry is, the official green or the homebrew brown, with a solid status badge, the source's
// name in bold, and "by <author>", linking to the source's page. It wraps inside its band.
// SourceBand.astro renders the same markup for Astro pages.
import type { SourceBandData } from '../../lib/source-band.ts';
import './shared.css';

export const sourceBandClass = (official: boolean) => `source-band source-band--${official ? 'official' : 'homebrew'}`;

export const statusLabel = (official: boolean) => (official ? 'Official' : 'Homebrew');

export interface SourceBandProps {
  band: SourceBandData;
  /** The band's link: its source page's path under the site base, resolved. */
  href: string;
}

export default function SourceBand({ band, href }: SourceBandProps) {
  return (
    <a class={sourceBandClass(band.official)} href={href}>
      <span class="source-band__badge">{statusLabel(band.official)}</span>
      <span class="source-band__name">{band.name}</span>
      <span class="source-band__by">by {band.author}</span>
    </a>
  );
}
