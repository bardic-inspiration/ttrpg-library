// The preview body (docs/site/components.md#component-reference "PanelHead"): what a preview shows under its
// head while its fragment loads, fails, or arrives. The preview pane, the Recent Searches preview,
// and the hover preview share its status text and its fragment wrapper.
import './shared.css';

export type PreviewBodyState = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; html: string };

/** The status line for a loading or failed fragment, or the fragment the build rendered. */
export default function PreviewBody(body: PreviewBodyState) {
  if (body.state === 'loading') return <p class="meta preview-body__status">Loading the preview…</p>;
  if (body.state === 'failed') return <p class="meta preview-body__status">The preview couldn’t be loaded. Open the page instead.</p>;
  return <div class="preview-pane__fragment" dangerouslySetInnerHTML={{ __html: body.html }} />;
}
