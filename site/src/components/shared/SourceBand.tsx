// The source band (docs/styling.md#shared-components "Source band"): a tinted band, bordered in a
// mid tint, that says whose an entry is, the official green or the homebrew brown, with a solid
// status tag, the source's name in bold ink, and "by <author>", linking to the source's page. It
// sizes to its content and wraps inside its column. SourceBand.astro renders the same markup for
// Astro pages.
import type { SourceBandData } from '../../lib/source-band.ts';
import './shared.css';

export const sourceBandClass = (official: boolean) => `source-band source-band--${official ? 'official' : 'homebrew'}`;

export const statusLabel = (official: boolean) => (official ? 'Official' : 'Homebrew');

/** A status tag's classes (docs/styling.md#shared-components "Status tag"); `solid` sets it in white on its status color. */
export const statusTagClass = (official: boolean, solid = false) =>
  ['status-tag', `status-tag--${official ? 'official' : 'homebrew'}`, solid ? 'status-tag--solid' : ''].filter(Boolean).join(' ');

export interface SourceBandProps {
  band: SourceBandData;
  /** The band's link: its source page's path under the site base, resolved. */
  href: string;
}

export default function SourceBand({ band, href }: SourceBandProps) {
  return (
    <a class={sourceBandClass(band.official)} href={href}>
      <span class={statusTagClass(band.official, true)}>{statusLabel(band.official)}</span>
      <span class="source-band__name">{band.name}</span>
      <span class="source-band__by">by {band.author}</span>
    </a>
  );
}
