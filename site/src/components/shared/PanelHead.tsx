// The panel head (docs/site/components.md#component-reference "PanelHead"): the head of every preview and
// panel overlay: an eyebrow in the accent, the title at the panel size, an optional subtitle, an
// actions slot beside the Close button, and a slot below for what belongs under the title (a source
// band, a row of buttons). The preview pane, the rules list's preview, the hover preview, the Recent
// Searches preview, and the Collection all build their heads here.
import type { ComponentChildren } from 'preact';
import CloseIcon from '#site/icons/Close.tsx';
import Button from './Button.tsx';
import './shared.css';

export interface PanelHeadProps {
  eyebrow: ComponentChildren;
  title: ComponentChildren;
  /** The title's id, for the panel that `aria-labelledby` names it. */
  titleId?: string;
  subtitle?: ComponentChildren;
  /** A subtitle the build rendered as HTML, as an entry's preview fragment carries it. */
  subtitleHtml?: string;
  /** Above the eyebrow, as a "← Back" link. */
  lead?: ComponentChildren;
  /** Beside the Close button. */
  actions?: ComponentChildren;
  /** Shows a ghost Close button that calls this. */
  onClose?: () => void;
  closeLabel?: string;
  class?: string;
  /** Below the subtitle. */
  children?: ComponentChildren;
}

export default function PanelHead({ eyebrow, title, titleId, subtitle, subtitleHtml, lead, actions, onClose, closeLabel = 'Close', class: extra, children }: PanelHeadProps) {
  return (
    <div class={['panel-head', extra].filter(Boolean).join(' ')}>
      {lead}
      <div class="panel-head__top">
        <p class="label panel-head__eyebrow">{eyebrow}</p>
        {actions}
        {onClose && (
          <Button variant="ghost" class="panel-head__close" label={closeLabel} onClick={onClose}>
            <CloseIcon />
          </Button>
        )}
      </div>
      <h2 class="panel-head__title" id={titleId}>
        {title}
      </h2>
      {subtitle && <p class="meta panel-head__subtitle">{subtitle}</p>}
      {subtitleHtml && <p class="meta panel-head__subtitle" dangerouslySetInnerHTML={{ __html: subtitleHtml }} />}
      {children}
    </div>
  );
}
