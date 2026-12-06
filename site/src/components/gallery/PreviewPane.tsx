// A type list's preview pane (docs/site.md#gallery "The preview pane"): one entry without leaving the
// list. Its head sticks at its top: the key line as an eyebrow with a Ghost Close button, the name,
// the subtitle, the source band, and Open page and the Collection button. Then the summary, the
// stat block from the entry's preview fragment, fetched only when it's shown, and a foot with its
// source and "Esc closes". Beside the results it's a region the reader keeps stepping the list
// beside; below the pane breakpoint, it's the shared Drawer risen from the bottom, modal over a scrim.
import { useEffect, useState } from 'preact/hooks';
import { fetchFresh } from '../../lib/fetch-fresh.ts';
import type { LibraryRecord } from '../../lib/gallery/config.ts';
import { footSource, previewUrl } from '../../lib/gallery/preview.ts';
import type { SourceBandData } from '../../lib/source-band.ts';
import CloseIcon from '../../icons/Close.tsx';
import ExternalIcon from '../../icons/External.tsx';
import EntryCart from '../cart/EntryCart.tsx';
import Button from '../shared/Button.tsx';
import Kbd from '../shared/Kbd.tsx';
import PreviewShell from '../shared/PreviewShell.tsx';
import SourceBand from '../shared/SourceBand.tsx';

export interface PreviewPaneProps {
  record: LibraryRecord;
  /** The site base, for the fragment's and the source page's URLs. */
  base: string;
  /** Its key line (docs/site.md#key-lines). */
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

type Body = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; html: string };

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
    <div class="preview-pane__intro">
      <div class="preview-pane__top">
        <p class="preview-pane__key">{keyLine}</p>
        <Button variant="ghost" class="preview-pane__close" label="Close preview" onClick={onClose}>
          <CloseIcon />
        </Button>
      </div>
      <h2 class="preview-pane__name" id={nameId}>
        {record.name}
      </h2>
      {subtitle && <p class="preview-pane__subtitle">{subtitle}</p>}
      {band && <SourceBand band={band} href={`${base}${band.path}`} />}
      <div class="preview-pane__actions">
        <a class="button button--secondary preview-pane__open" href={record.url} onClick={onOpen}>
          Open page <ExternalIcon />
        </a>
        <EntryCart entry={record} variant="secondary" class="preview-pane__cart" />
      </div>
    </div>
  );
  // Focusable, so a stat block with no links can still be scrolled from the keyboard.
  const main = (
    <div class="preview-pane__main" tabIndex={0}>
      {record.summary && <p class="preview-pane__summary">{record.summary}</p>}
      {body.state === 'loading' && <p class="preview-pane__status">Loading the preview…</p>}
      {body.state === 'failed' && <p class="preview-pane__status">The preview couldn’t be loaded. Open the page instead.</p>}
      {/* The build rendered the fragment from the library's own template (pages/preview/). */}
      {body.state === 'ready' && <div class="preview-pane__fragment" dangerouslySetInnerHTML={{ __html: body.html }} />}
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
