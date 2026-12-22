// SectionHeading's class names (docs/site/components.md#component-reference "SectionHeading"), in one place
// so a heading built as an HTML string (the detail page's lore) matches the component's markup.

export type SectionHeadingVariant = 'page' | 'margin';

/** The classes of a heading's wrapper and of its title element. A margin heading is its own title. */
export function sectionHeadingClasses(variant: SectionHeadingVariant = 'page', accent = false, ribbon = false): { wrapper: string; title: string } {
  return variant === 'margin'
    ? { wrapper: '', title: 'section-heading section-heading--margin label label--sm' }
    : { wrapper: `section-heading section-heading--page${accent ? ' section-heading--accent' : ''}${ribbon ? ' section-heading--ribbon' : ''}`, title: 'section-heading__title' };
}

/** A page-variant heading as HTML, for a section assembled as a string: `title` must already be safe. */
export function sectionHeadingHtml(level: number, id: string, title: string, accent = false): string {
  const { wrapper, title: titleClass } = sectionHeadingClasses('page', accent);
  const tag = `h${Math.min(Math.max(level, 1), 6)}`;
  return `<div class="${wrapper}"><${tag} id="${id}" class="${titleClass}">${title}</${tag}></div>`;
}
