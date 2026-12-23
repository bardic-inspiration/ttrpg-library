// PageHero (docs/site/components.md#component-reference "PageHero"): the one head every page opens with, on a sheet
// tinted in the page's accent. The eyebrow, the h1 name, an italic line under it, the summary, and the page's
// buttons read down the left; the corner holds whose the page is, or a tool's main buttons; the foot
// holds what makes the page its own kind (a class's facts, a rules page's contents). `size` is the title's:
// `tool` for lists, forms, and account pages, `page` for entries and rules, `cover` for a source and the
// landing page. `inset` makes it the head of the Sheet that holds it, in place of a sheet of its own.
// Rendered in an island or statically from Astro, whose named slots fill the same props.
import type { ComponentChildren } from 'preact';
import Media from './Media.tsx';
import './shared.css';

export type HeroSize = 'tool' | 'page' | 'cover';

export interface PageHeroProps {
  name: string;
  /** What the h1 shows in place of the name's text: the landing page's logo, whose alt text is the name. */
  title?: ComponentChildren;
  eyebrow?: string | undefined;
  /** The italic line under the name, as HTML. */
  subtitle?: string | undefined;
  /** The italic line as plain text, in place of a subtitle: who a source is by. */
  byline?: string | undefined;
  summary?: ComponentChildren;
  /** A link that ends the summary, such as a character's "Lore ↓" down to its Lore section. */
  summaryLink?: { href: string; label: string } | undefined;
  /** The art's source URL. */
  image?: string | undefined;
  size?: HeroSize;
  /** The library's own page, not an entry's or a source's: tinted in gilt, with its words in ink. */
  gilt?: boolean;
  /** The head of the Sheet around it, reaching that sheet's edges. */
  inset?: boolean;
  class?: string;
  /** Above everything, edge to edge: a subclass's parent-class band. */
  top?: ComponentChildren;
  /** After the summary, before the buttons. */
  intro?: ComponentChildren;
  actions?: ComponentChildren;
  corner?: ComponentChildren;
  /** Across the foot, edge to edge. */
  footer?: ComponentChildren;
}

export default function PageHero({ name, title, eyebrow, subtitle, byline, summary, summaryLink, image, size = 'page', gilt = false, inset = false, class: extra, top, intro, actions, corner, footer }: PageHeroProps) {
  // A slash isn't a break point, so "Antipathy/Sympathy" could set a phone page's width.
  const nameParts = name.split('/');
  return (
    <header class={['page-hero', `page-hero--${size}`, gilt && 'page-hero--gilt', inset && 'page-hero--inset', extra].filter(Boolean).join(' ')}>
      {top}
      <div class="page-hero__main">
        {eyebrow && <p class="label page-hero__eyebrow">{eyebrow}</p>}
        <div class="page-hero__intro">
          <h1 class="page-hero__name">{title ?? nameParts.map((part, i) => <>{i > 0 && <>/<wbr /></>}{part}</>)}</h1>
          {subtitle && <p class="page-hero__subtitle" dangerouslySetInnerHTML={{ __html: subtitle }} />}
          {byline && <p class="page-hero__subtitle">{byline}</p>}
          {summary && (
            <p class="page-hero__summary">
              {summary}
              {summaryLink && <>{' '}<a class="page-hero__summary-link" href={summaryLink.href}>{summaryLink.label}<span aria-hidden="true">{' '}↓</span></a></>}
            </p>
          )}
          {intro}
          {actions}
        </div>
        {corner && <div class="page-hero__corner">{corner}</div>}
        {image && (
          <div class="page-hero__art">
            <Media variant="art" name={name} src={image} />
          </div>
        )}
      </div>
      {footer}
    </header>
  );
}
