// A type list's preview pane (docs/site/gallery.md#gallery "The preview pane"): one entry without leaving the
// list. Its head sticks at its top: the key line as an eyebrow with a Ghost Close button, the name,
// the subtitle, the source band, and Open page and the Collection button. Then the summary, the
// stat block from the entry's preview fragment, fetched only when it's shown, and a foot with its
// source and "Esc closes". Beside the results it's a region the reader keeps stepping the list
// beside; below the pane breakpoint, it's the shared Dialog risen from the bottom, modal over a scrim.
import { useEffect, useState } from 'preact/hooks';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { LibraryRecord } from '#site/lib/gallery/config.ts';
import { footSource, previewUrl } from '#site/lib/gallery/preview.ts';
import type { SourceBandData } from '#site/lib/shared/source-band.ts';
import ExternalIcon from '#site/icons/External.tsx';
import CollectButton from '../collection/CollectButton.tsx';
import Kbd from '../shared/Kbd.tsx';
import PanelHead from '../shared/PanelHead.tsx';
import PreviewBody, { type PreviewBodyState } from '../shared/PreviewBody.tsx';
import PreviewShell from '../shared/PreviewShell.tsx';
import SourceBand from '../shared/SourceBand.tsx';

export interface PreviewPaneProps {
  record: LibraryRecord;
  /** The site base, for the fragment's and the source page's URLs. */
  base: string;
  /** Its key line (docs/site/gallery.md#key-lines). */
  keyLine: string;
  subtitle?: string;
  /** Its source band, from the build. */
  band?: SourceBandData;
  /** Its source's name, as the Source column reads it. */
  source: string;
  /** A sheet over the page, modal, rather than a pane beside the results. */
  modal: boolean;
  onClose: () => void;
  /** Called as Open page is followed, before the page changes. */
  onOpen: () => void;
  /** A fragment to show without fetching, for tests. */
  fragment?: string;
}

/** Each fragment the page has fetched, by URL, so stepping back to a row doesn't fetch it again. */
const fetched = new Map<string, string>();

type Body = PreviewBodyState;

export default function PreviewPane({ record, base, keyLine, subtitle, band, source, modal, onClose, onOpen, fragment }: PreviewPaneProps) {
  const url = previewUrl(base, record);
  const [body, setBody] = useState<Body>(() => {
    const html = fragment ?? fetched.get(url);
    return html === undefined ? { state: 'loading' } : { state: 'ready', html };
  });
  const nameId = 'preview-pane-name';

  useEffect(() => {
    const known = fragment ?? fetched.get(url);
    if (known !== undefined) {
      setBody({ state: 'ready', html: known });
      return;
    }
    setBody({ state: 'loading' });
    let current = true;
    fetchFresh(url)
      .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
      .then((html) => {
        fetched.set(url, html);
        if (current) setBody({ state: 'ready', html });
      })
      .catch(() => current && setBody({ state: 'failed' }));
    return () => {
      current = false;
    };
  }, [url, fragment]);

  const intro = (
    <PanelHead eyebrow={keyLine} title={record.name} titleId={nameId} subtitle={subtitle} onClose={onClose} closeLabel="Close preview">
      {band && <SourceBand band={band} href={`${base}${band.path}`} />}
      <div class="preview-pane__actions">
        <a class="button button--secondary preview-pane__open" href={record.url} onClick={onOpen}>
          Open page <ExternalIcon />
        </a>
        <CollectButton entry={record} variant="secondary" class="preview-pane__collection" />
      </div>
    </PanelHead>
  );
  // Focusable, so a stat block with no links can still be scrolled from the keyboard.
  const main = (
    <div class="preview-pane__main" tabIndex={0}>
      {record.summary && <p class="preview-pane__summary">{record.summary}</p>}
      {/* The build rendered the fragment from the library's own template (pages/preview/). */}
      <PreviewBody {...body} />
    </div>
  );
  const foot = (
    <p class="preview-pane__foot-line">
      <span class="preview-pane__source">{footSource(record, source)}</span>
      <span class="preview-pane__hint">
        <Kbd>Esc</Kbd> closes
      </span>
    </p>
  );

  return (
    <PreviewShell id="preview-sheet" labelledBy={nameId} open modal={modal} onClose={onClose} type={record.type} scrollKey={url} head={intro} foot={foot}>
      {main}
    </PreviewShell>
  );
}
