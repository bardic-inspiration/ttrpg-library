// The shared interaction components (docs/site/components.md#component-reference): every page builds its
// disclosures, buttons, checkboxes, dialogs, and card links through the components in
// site/src/components/shared/, so each pattern has one look and one behavior. The scan fails when a
// page or component outside that folder builds one of its own.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { createContainer } from '#tests/support/container.ts';
import Button from '#site/components/shared/Button.tsx';
import CardLink, { linkedCard } from '#site/components/shared/CardLink.tsx';
import { Details, DisclosureButton } from '#site/components/shared/Disclosure.tsx';
import SourceBand from '#site/components/shared/SourceBand.tsx';
import EntryRow from '#site/components/shared/EntryRow.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import PanelHead from '#site/components/shared/PanelHead.tsx';
import SectionHeading from '#site/components/shared/SectionHeading.astro';
import Tag from '#site/components/shared/Tag.tsx';
import Kbd from '#site/components/shared/Kbd.tsx';
import Toast from '#site/components/shared/Toast.astro';
import { Chip, PressButton, Segmented, SortButton } from '#site/components/shared/Controls.tsx';
import Popover from '#site/components/shared/Popover.tsx';
import Count from '#site/components/shared/Count.tsx';
import Rating from '#site/components/shared/Rating.tsx';
import RatingInput from '#site/components/shared/RatingInput.tsx';
import Callout from '#site/components/shared/Callout.tsx';
import Slider, { markerPosition } from '#site/components/shared/Slider.tsx';
import RepeatList, { move } from '#site/components/shared/RepeatList.tsx';
import TabsAstro from '#site/components/shared/Tabs.astro';
import PageFormDemo from '#site/styleguide/PageFormDemo.tsx';

const SRC = new URL('../../site/src/', import.meta.url).pathname;
const SHARED = 'components/shared/';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return sources(path);
    return /\.(astro|tsx|css)$/.test(d.name) ? [path] : [];
  });
}

/** The markup a source builds itself: an Astro file's template, or a whole TSX file. */
const markup = (file: string, text: string) => (file.endsWith('.astro') ? text.replace(/^---[\s\S]*?\n---/, '') : text);

/** The count classes Count replaced: a number beside a label or on a control is a Count. */
const COUNT = /\b(?:button|filter-button|menu|contents|landing|entry-margin|toc)__count\b|\blist-table__group-count\b/;

/** What a page or component outside the shared folder may not build on its own. */
const OWN_MARKUP: [string, RegExp][] = [
  ['a disclosure', /<details\b|<summary\b|aria-expanded/],
  ['a button', /<button\b/],
  ['a checkbox', /type=["']checkbox["']/],
  ['a keyboard hint', /<kbd\b/],
  ['a dialog', /<dialog\b/],
  ['a floating panel', /role=["']dialog["']/],
  ['a preview head', /\b(?:preview-pane__(?:top|key|name|close)|hover-preview__(?:eyebrow|title)|search-dialog__preview-(?:eyebrow|title)|collection__(?:heading|title))\b/],
  ['a count', COUNT],
  ['a card grid', /\bcard-grid\b/],
  ['a table', /<table\b/],
  ['a copy-link button', /\bdata-copy-(?:id|href)\b/],
  ['a level badge', /\blevel-badge\b/],
  // A filter field. A form field that submits, with a `name`, is the search form the header and
  // landing page show until their script loads.
  ['a listbox option', /role=["']option["']/],
  ['a search field', /<input\b(?![^>]*\bname=)[^>]*\btype=["']search["']/],
];

/** The pattern a stylesheet outside the shared folder may not restyle, as the components own it. */
const OWN_STYLE: [string, RegExp][] = [
  ['the disclosure', /\.chevron\b|::-webkit-details-marker|\bsummary\b\s*[{:,.]|\.disclosure\b/],
  ['the card link', /\.card-link::after|\.linked-card\b/],
  ['a count', COUNT],
  ['a pill', /\{[^{}]*border-radius:\s*var\(--chip-radius\)[^{}]*\bpadding\b[^{}]*\}/],
  ['a status tag', /var\(--tag-radius\)|background:\s*var\(--color-(?:official|homebrew)-bg\)/],
  ['a card surface', /\{(?=[^{}]*\bborder-radius:\s*var\(--card-radius\))(?=[^{}]*:\s*var\(--sheet-)[^{}]*\}/],
  ['a card grid', /grid-template-columns:[^;{}]*var\(--card-min-width\)/],
  ['a level badge', /\.level-badge\b/],
];

/** A card: an element whose class list holds `card`. */
const CARD = /class=(?:"(?:[^"]*\s)?card(?:\s[^"]*)?"|\{`card[\s$`])/;

/** Every rule a source breaks, by what it builds itself. */
function violations(file: string, text: string): string[] {
  const found: string[] = [];
  if (file.endsWith('.css')) {
    for (const [name, pattern] of OWN_STYLE) if (pattern.test(text)) found.push(`restyles ${name}`);
    return found;
  }
  const own = markup(file, text);
  for (const [name, pattern] of OWN_MARKUP) if (pattern.test(own)) found.push(`builds ${name}`);
  if (CARD.test(own) && (/<a\b/.test(own) || !/<CardLink\b/.test(own))) found.push('builds a card link');
  return found;
}

describe('pages build interaction patterns only through the shared components', () => {
  const files = sources(SRC).filter((file) => !relative(SRC, file).startsWith(SHARED));

  it.each(files.map((file) => [relative(SRC, file), file]))('%s', (_, file) => {
    expect(violations(file, readFileSync(file, 'utf8'))).toEqual([]);
  });

  it('renders a ref row and an option row', () => {
    const ref = renderToString(h(EntryRow, { variant: 'ref', html: '2 <a href="/x/">Ogre</a>' }));
    expect(ref).toBe('<li class="entry-row entry-row--ref"><span><!--$-->2 <a href="/x/">Ogre</a></span></li>'.replace('<!--$-->', ''));
    const option = renderToString(h(EntryRow, { variant: 'option', id: 'o1', href: '/x/', name: 'Ogre', query: 'og', keyLine: 'Creature', type: 'creature', active: true }));
    expect(option).toContain('role="option"');
    expect(option).toContain('aria-selected="true"');
    expect(option).toContain('<mark class="entry-row__match">Og</mark>re');
    const plain = renderToString(h(EntryRow, { variant: 'option', id: 'o2', name: 'Recent Searches', active: false }));
    expect(plain).toMatch(/^<div[^>]*role="option"/);
  });

  it('fails a page that builds its own listbox option', () => {
    expect(violations('x.tsx', '<a role="option" href="/x/">X</a>')).toEqual(['builds a listbox option']);
  });

  it('fails a page that builds its own search field', () => {
    expect(violations('x.tsx', '<input type="search" />')).toEqual(['builds a search field']);
    expect(violations('x.astro', '<input id="q" type="search" placeholder="Find" />')).toEqual(['builds a search field']);
    expect(violations('x.astro', '<input id="q" name="q" type="search" />')).toEqual([]);
  });

  it('fails a page that builds its own disclosure, button, checkbox, keyboard hint, dialog, table, count, pill, status tag, card link, card surface, or card grid', () => {
    expect(violations('x.tsx', '<details><summary>More</summary></details>')).toEqual(['builds a disclosure']);
    expect(violations('x.tsx', '<span aria-expanded={open} />')).toEqual(['builds a disclosure']);
    expect(violations('x.astro', '---\nconst a = 1;\n---\n<button type="button">Go</button>')).toEqual(['builds a button']);
    expect(violations('x.tsx', '<input type="checkbox" />')).toEqual(['builds a checkbox']);
    expect(violations('x.tsx', '<kbd>Esc</kbd>')).toEqual(['builds a keyboard hint']);
    expect(violations('x.tsx', '<dialog open>Hi</dialog>')).toEqual(['builds a dialog']);
    expect(violations('x.tsx', '<button data-copy-id="a">Copy</button>')).toEqual(['builds a button', 'builds a copy-link button']);
    expect(violations('x.astro', '---\n---\n<table><tr><td>1</td></tr></table>')).toEqual(['builds a table']);
    expect(violations('x.tsx', '<div role="dialog">Hi</div>')).toEqual(['builds a floating panel']);
    expect(violations('x.tsx', '<h2 class="preview-pane__name">Hi</h2>')).toEqual(['builds a preview head']);
    expect(violations('x.tsx', '<span class="menu__count">3</span>')).toEqual(['builds a count']);
    expect(violations('x.css', '.contents__count { font-size: 1rem; }')).toEqual(['restyles a count']);
    expect(violations('x.css', '.pill { border-radius: var(--chip-radius); padding: 0 1px; }')).toEqual(['restyles a pill']);
    expect(violations('x.css', '.mark { background: var(--color-homebrew-bg); }')).toEqual(['restyles a status tag']);
    expect(violations('x.tsx', '<article class="card"><h2><a href={url}>Name</a></h2></article>')).toEqual(['builds a card link']);
    expect(violations('x.tsx', '<article class={`card ${linkedCard}`}><h2><CardLink href={url}>Name</CardLink></h2></article>')).toEqual([]);
    expect(violations('x.css', '.tree summary::-webkit-details-marker { display: none; }')).toEqual(['restyles the disclosure']);
    expect(violations('x.css', '.tile { border-radius: var(--card-radius); background: var(--sheet-bg); border: var(--sheet-border); }')).toEqual(['restyles a card surface']);
    expect(violations('x.css', '.row { grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--card-min-width)), 1fr)); }')).toEqual(['restyles a card grid']);
    expect(violations('x.tsx', '<ul class="card-grid"><li>x</li></ul>')).toEqual(['builds a card grid']);
    expect(violations('x.astro', '---\n---\n<span class="level-badge">3</span>')).toEqual(['builds a level badge']);
    expect(violations('x.css', '.level-badge--cell { color: red; }')).toEqual(['restyles a level badge']);
    expect(violations('x.css', '.card a::after, .card-link::after { inset: 0; }')).toEqual(['restyles the card link']);
  });
});

describe('the shared components (docs/site/components.md#component-reference)', () => {
  it('renders a button disclosure with its chevron on the left, naming the panel it opens', () => {
    const html = renderToString(h(DisclosureButton, { id: 't', controls: 'p', open: false, onToggle: () => {}, label: 'More' }));
    expect(html).toBe('<button type="button" class="disclosure" id="t" aria-expanded="false" aria-controls="p"><span class="chevron" aria-hidden="true"></span>More</button>');
  });

  it('names an icon-only disclosure for a screen reader and shows only its chevron', () => {
    const html = renderToString(h(DisclosureButton, { controls: 'p', open: true, onToggle: () => {}, label: 'Groups in Evocation', iconOnly: true }));
    expect(html).toBe('<button type="button" class="disclosure disclosure--icon" aria-expanded="true" aria-controls="p" aria-label="Groups in Evocation"><span class="chevron" aria-hidden="true"></span></button>');
  });

  it('renders a details disclosure, with an id, a type, and extra summary classes when given', () => {
    expect(renderToString(h(Details, { class: 'x', summary: 'More', children: 'Body' }))).toBe(
      '<details class="x"><summary class="disclosure"><span class="chevron" aria-hidden="true"></span>More</summary>Body</details>',
    );
    expect(renderToString(h(Details, { class: 'x', id: 'd', 'data-type': 'spell', summaryClass: 'y', open: true, summary: 'More', children: 'Body' }))).toBe(
      '<details class="x" id="d" data-type="spell" open><summary class="disclosure y"><span class="chevron" aria-hidden="true"></span>More</summary>Body</details>',
    );
  });

  it('renders each button variant', () => {
    for (const variant of ['primary', 'secondary'] as const) {
      expect(renderToString(h(Button, { variant, children: 'Go' }))).toBe(`<button type="button" class="button button--${variant}">Go</button>`);
    }
    expect(renderToString(h(Button, { variant: 'icon', label: 'Download', children: '↓' }))).toBe('<button type="button" class="button button--icon" aria-label="Download">↓</button>');
  });

  it('renders a ghost button, with a label as an icon alone', () => {
    expect(renderToString(h(Button, { variant: 'ghost', children: 'Copy link' }))).toBe('<button type="button" class="button button--ghost">Copy link</button>');
    expect(renderToString(h(Button, { variant: 'ghost', label: 'Contents', children: '≡' }))).toBe(
      '<button type="button" class="button button--ghost button--icon" aria-label="Contents">≡</button>',
    );
  });

  it('renders a Count as a pill or plain, marking zero and completing the number for a screen reader', () => {
    expect(renderToString(h(Count, { value: 3 }))).toBe('<span class="count count--pill">3</span>');
    expect(renderToString(h(Count, { value: 0 }))).toBe('<span class="count count--pill" data-count="0">0</span>');
    expect(renderToString(h(Count, { value: 12, variant: 'plain', hint: 'entries' }))).toBe('<span class="count count--plain">12<span class="visually-hidden"> entries</span></span>');
  });

  it('renders a count badge after a button’s content, marking a zero count', () => {
    for (const count of [3, 0]) {
      const preact = renderToString(h(Button, { variant: 'primary', count, children: 'Collection' }));
      expect(preact).toBe(`<button type="button" class="button button--primary">Collection<span class="count count--pill"${count === 0 ? ' data-count="0"' : ''}>${count}</span></button>`);
    }
  });

  it('renders a pressed primary button with aria-pressed', () => {
    expect(renderToString(h(Button, { variant: 'primary', 'aria-pressed': true, children: 'In collection' }))).toBe(
      '<button type="button" class="button button--primary" aria-pressed="true">In collection</button>',
    );
  });

  it('renders a keyboard hint', () => {
    expect(renderToString(h(Kbd, { children: 'Esc' }))).toBe('<kbd class="kbd">Esc</kbd>');
  });

  it('renders the toast as one polite status region, and its style guide sample as no live region', async () => {
    const container = await AstroContainer.create();
    expect(await container.renderToString(Toast)).toBe('<div id="toast" class="toast" role="status" aria-live="polite" aria-atomic="true"></div>');
    expect(await container.renderToString(Toast, { props: { sample: 'Link copied' } })).toBe('<p class="toast toast--sample">Link copied</p>');
    expect(await container.renderToString(Toast, { props: { sample: 'Deleted Ashen Wight', action: 'Undo' } })).toBe(
      '<p class="toast toast--sample"><span class="toast__message">Deleted Ashen Wight</span><button type="button" class="toast__action">Undo</button></p>',
    );
  });

  it('marks a card link and the card it covers', () => {
    expect(linkedCard).toBe('linked-card');
    expect(renderToString(h(CardLink, { href: '/x/', children: 'Name' }))).toBe('<a class="card-link" href="/x/">Name</a>');
  });

  it('renders the source band, official in green and homebrew in brown, with a solid status tag, linking to its source page', () => {
    const official = { official: true, name: 'SRD 5.2', author: 'Wizards of the Coast', path: 'dnd-5e-2024/sources/srd-5-2/' };
    const html = renderToString(h(SourceBand, { band: official, href: '/dnd-5e-2024/sources/srd-5-2/' }));
    expect(html).toBe(
      '<a class="source-band source-band--official" href="/dnd-5e-2024/sources/srd-5-2/"><span class="tag tag--status tag--official tag--solid">Official</span><span class="source-band__name">SRD 5.2</span><span class="source-band__by">by Wizards of the Coast</span></a>',
    );
    const homebrew = { official: false, name: 'Uncollected homebrew', author: 'bardic-inspiration', path: 'dnd-5e-2024/sources/uncollected-bardic-inspiration/' };
    const brown = renderToString(h(SourceBand, { band: homebrew, href: '/dnd-5e-2024/sources/uncollected-bardic-inspiration/' }));
    expect(brown).toContain('class="source-band source-band--homebrew"');
    expect(brown).toContain('<span class="tag tag--status tag--homebrew tag--solid">Homebrew</span>');
  });

  it('renders a section heading: its heading, its description, and its action naming its section for assistive technology', async () => {
    const container = await createContainer();
    const html = await container.renderToString(SectionHeading, {
      props: { id: 's-creature', title: 'Creatures', description: '329', action: { href: '/c/', label: 'Browse in the Library', context: 'Creatures' }, accent: true },
    });
    expect(html).toBe(
      '<div class="section-heading section-heading--page section-heading--accent"><h2 class="section-heading__title" id="s-creature">Creatures</h2><span class="section-heading__description">329</span><a class="section-heading__action" href="/c/">Browse in the Library<span class="visually-hidden">: Creatures</span><span aria-hidden="true"> →</span></a></div>',
    );
    expect(await container.renderToString(SectionHeading, { props: { id: 'r', title: 'Recently added' } })).toBe('<div class="section-heading section-heading--page"><h2 class="section-heading__title" id="r">Recently added</h2></div>');
  });

  it('renders an entry row: its name, its key line, and its second line, in its type’s accent', () => {
    expect(renderToString(h(EntryRow, { href: '/a/', name: 'Aboleth', keyLine: 'CR 10 · Aberration' }))).toBe(
      '<li class="entry-row"><a href="/a/"><span class="entry-row__name">Aboleth</span><span class="entry-row__key">CR 10 · Aberration</span></a></li>',
    );
    expect(renderToString(h(EntryRow, { href: '/b/', name: 'Aldric', keyLine: 'Wizard 6', line: 'Uncollected homebrew · bardic-inspiration', type: 'character' }))).toBe(
      '<li class="entry-row" data-type="character"><a href="/b/"><span class="entry-row__name">Aldric</span><span class="entry-row__key">Wizard 6</span><span class="entry-row__line">Uncollected homebrew · bardic-inspiration</span></a></li>',
    );
  });

  it('renders an entry row with cross-source tagging, overflow, and an action', () => {
    const cross = { href: '/c/', name: 'Bramble Scale Mail', keyLine: 'Uncommon Armor', type: 'item', source: { official: false, name: 'Bardic Compendium' }, overflow: true };
    const crossHtml = renderToString(h(EntryRow, cross));
    expect(crossHtml).toBe(
      '<li class="entry-row entry-row--homebrew" data-type="item" data-overflow><a href="/c/"><span class="entry-row__name">Bramble Scale Mail</span><span class="entry-row__key">Uncommon Armor</span><span class="entry-row__line entry-row__source"><span class="tag tag--status tag--homebrew">Homebrew</span><span>Bardic Compendium</span></span></a></li>',
    );
    expect(renderToString(h(EntryRow, { href: '/a/', name: 'Aboleth', action: h(Button, { variant: 'icon', label: 'Remove Aboleth', children: '×' }) }))).toBe(
      '<li class="entry-row entry-row--action"><a href="/a/"><span class="entry-row__name">Aboleth</span></a><button type="button" class="button button--icon" aria-label="Remove Aboleth">×</button></li>',
    );
  });

  it('renders a sheet dialog named by its heading, with a head, a body, and a foot when given', () => {
    const html = renderToString(
      h(Dialog, { id: 'd', placement: 'right', labelledBy: 'd-title', open: false, onClose: () => {}, head: h('h2', { id: 'd-title' }, 'Collection'), foot: 'Foot', children: 'Body' }),
    );
    expect(html).toBe(
      '<dialog id="d" class="dialog dialog--right" aria-labelledby="d-title"><div class="dialog__sheet"><header class="dialog__head"><h2 id="d-title">Collection</h2></header><div class="dialog__body">Body</div><footer class="dialog__foot">Foot</footer></div></dialog>',
    );
    const sample = renderToString(h(Dialog, { id: 'd', placement: 'right', labelledBy: 'd-title', open: true, sample: true, onClose: () => {}, head: 'Head', children: 'Body' }));
    expect(sample).toContain('<dialog id="d" class="dialog dialog--right dialog--sample" aria-labelledby="d-title" open>');
    expect(sample).not.toContain('dialog__foot');
  });

  it('renders a dialog risen from the bottom with `placement="bottom"`', async () => {
    const html = renderToString(h(Dialog, { id: 'd', placement: 'bottom', labelledBy: 'd-title', open: false, onClose: () => {}, head: 'Head', children: 'Body' }));
    expect(html).toContain('<dialog id="d" class="dialog dialog--bottom" aria-labelledby="d-title">');
  });

  it('renders a centered dialog as its caller’s markup, named by its label', () => {
    const html = renderToString(h(Dialog, { id: 'd', label: 'Recent Searches', open: false, onClose: () => {}, children: h('p', null, 'Body') }));
    expect(html).toBe('<dialog id="d" class="dialog dialog--center" aria-label="Recent Searches"><p>Body</p></dialog>');
  });

  it('renders a panel head with its eyebrow, title, subtitle, and Close button', () => {
    const html = renderToString(h(PanelHead, { eyebrow: 'Spell', title: 'Fireball', titleId: 't', subtitle: 'Level 3', onClose: () => {}, closeLabel: 'Close preview' }));
    expect(html).toContain('<p class="label panel-head__eyebrow">Spell</p>');
    expect(html).toContain('<h2 class="panel-head__title" id="t">Fireball</h2>');
    expect(html).toContain('<p class="meta panel-head__subtitle">Level 3</p>');
    expect(html).toContain('aria-label="Close preview"');
    expect(renderToString(h(PanelHead, { eyebrow: 'Spell', title: 'Fireball' }))).not.toContain('<button');
  });


  it('covers the card with the card link only in a card with `linked-card`', () => {
    const css = readFileSync(join(SRC, 'components/shared/styles/card-link.css'), 'utf8');
    expect(css).toMatch(/\.linked-card \.card-link \{\s*&::after \{\s*content: '';\s*position: absolute;\s*inset: 0;/);
    expect(css).not.toMatch(/^\s*\.card-link \{/m);
  });

  it('renders a tag: a status in its color, solid, short, or a badge', () => {
    expect(renderToString(h(Tag, { official: true }))).toBe('<span class="tag tag--status tag--official">Official</span>');
    expect(renderToString(h(Tag, { official: false }))).toBe('<span class="tag tag--status tag--homebrew">Homebrew</span>');
    expect(renderToString(h(Tag, { official: true, solid: true }))).toBe('<span class="tag tag--status tag--official tag--solid">Official</span>');
    expect(renderToString(h(Tag, { variant: 'short', official: false }))).toBe(
      '<span class="tag tag--short tag--homebrew" title="Homebrew"><span aria-hidden="true">HB</span><span class="visually-hidden">Homebrew</span></span>',
    );
    expect(renderToString(h(Tag, { variant: 'short', official: true }))).toContain('<span aria-hidden="true">SRD</span><span class="visually-hidden">Official</span>');
    expect(renderToString(h(Tag, { variant: 'badge', solid: true, children: 'Dex' }))).toBe('<span class="tag tag--badge tag--solid">Dex</span>');
    expect(renderToString(h(Tag, { variant: 'badge', tone: 'type', 'data-type': 'spell', children: 'Spell' }))).toBe('<span class="tag tag--badge tag--type" data-type="spell">Spell</span>');
  });

  it('renders a chip as a toggle, a link, a removable value, or a static mark', () => {
    expect(renderToString(h(Chip, { pressed: true, onChange: () => {}, children: '2nd' }))).toBe('<button type="button" class="chip chip--neutral" aria-pressed="true">2nd</button>');
    expect(renderToString(h(Chip, { as: 'link', tone: 'rule', href: '/dnd-5e-2024/rules/glossary/#glossary-dash', children: 'Dash' }))).toBe(
      '<a class="chip chip--rule" href="/dnd-5e-2024/rules/glossary/#glossary-dash">Dash</a>',
    );
    expect(renderToString(h(Chip, { as: 'removable', onRemove: () => {}, children: 'Undead' }))).toBe(
      '<button type="button" class="chip chip--neutral" aria-label="Remove Undead">Undead<span aria-hidden="true"> ×</span></button>',
    );
    expect(renderToString(h(Chip, { as: 'static', children: 'Wizard' }))).toBe('<span class="chip chip--neutral">Wizard</span>');
    expect(renderToString(h(Chip, { as: 'static', html: 'a <b>b</b>' }))).toBe('<span class="chip chip--neutral"><span>a <b>b</b></span></span>');
  });

  it('renders a suggestion chip as a button in the suggestion tone', () => {
    expect(renderToString(h(Chip, { tone: 'suggestion', onPress: () => {}, children: 'HP is off for CR 5' }))).toBe('<button type="button" class="chip chip--suggestion">HP is off for CR 5</button>');
  });

  it('draws a tag chip’s end and tail around its label, hidden from assistive technology, and names a removable tag by its label', () => {
    expect(renderToString(h(Chip, { as: 'link', tone: 'rule', layout: 'tag', href: '/x/#dash', text: 'Dash' }))).toBe(
      '<a class="chip chip--rule chip--tag" href="/x/#dash"><span class="chip__end" aria-hidden="true"></span><span class="chip__label">Dash</span><span class="chip__tail" aria-hidden="true"></span></a>',
    );
    expect(renderToString(h(Chip, { as: 'removable', layout: 'tag', onRemove: () => {}, children: 'Undead' }))).toContain('aria-label="Remove Undead"');
  });

  it('renders a pressed button, active while it is pressed', () => {
    expect(renderToString(h(PressButton, { pressed: true, onChange: () => {}, class: 'x', children: 'Ritual' }))).toBe('<button type="button" class="x" aria-pressed="true" data-active="true">Ritual</button>');
    expect(renderToString(h(PressButton, { pressed: false, onChange: () => {}, class: 'x', children: 'Ritual' }))).toBe('<button type="button" class="x" aria-pressed="false">Ritual</button>');
  });

  it('renders a segmented control as a named group with its choice pressed', () => {
    const html = renderToString(h(Segmented, { label: 'Layout', value: 'b', onChange: () => {}, options: [{ value: 'a', children: 'A' }, { value: 'b', children: 'B' }] }));
    expect(html).toBe('<div class="segmented" role="group" aria-label="Layout"><button type="button" class="segmented__option" aria-pressed="false">A</button><button type="button" class="segmented__option" aria-pressed="true">B</button></div>');
  });

  it('renders a rating with its accessible text, the mean to one decimal, and a dash for none', () => {
    const compact = renderToString(h(Rating, { mean: 4.2, count: 5 }));
    expect(compact).toContain('4.2');
    expect(compact).toContain('(5)');
    expect(compact).toContain('<span class="visually-hidden">4.2 out of 5, 5 reviews</span>');
    expect(renderToString(h(Rating, { mean: 4, count: 1 }))).toContain('4.0 out of 5, 1 review<');
    const none = renderToString(h(Rating, { mean: null }));
    expect(none).toContain('title="No ratings yet"');
    expect(none).toContain('–');
  });

  it('presents an individual review as whole stars while keeping aggregate precision', () => {
    const own = renderToString(h(Rating, { value: 4 }));
    const aggregate = renderToString(h(Rating, { mean: 4 }));
    expect(own.match(/\b4(?:\.0)?\b/g)).toEqual(['4', '4']);
    expect(aggregate.match(/\b4(?:\.0)?\b/g)).toEqual(['4.0', '4.0']);
  });

  it('fills the large rating to the nearest whole star', () => {
    const filled = (mean: number) => (renderToString(h(Rating, { mean, size: 'large' })).match(/data-filled/g) ?? []).length;
    expect(filled(0)).toBe(0);
    expect(filled(3.4)).toBe(3);
    expect(filled(3.5)).toBe(4);
    expect(filled(5)).toBe(5);
  });

  it('renders a rating input as a named group with exactly the chosen star pressed', () => {
    const html = renderToString(h(RatingInput, { value: 3, onChange: () => {}, label: 'Your rating' }));
    expect(html).toContain('role="group" aria-label="Your rating"');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(4);
    expect(renderToString(h(RatingInput, { value: 0, onChange: () => {}, label: 'x' }))).not.toContain('aria-pressed="true"');
  });

  it('renders an entry row’s rating only when given', () => {
    const base = { href: '/x/', name: 'Cinder Hound' };
    expect(renderToString(h(EntryRow, base))).not.toContain('rating');
    expect(renderToString(h(EntryRow, { ...base, rating: { mean: 4.2, count: 5 } }))).toContain('4.2 out of 5, 5 reviews');
  });

  it('renders a sort button with its direction’s arrow only while its column is the sort', () => {
    expect(renderToString(h(SortButton, { direction: 'desc', onClick: () => {}, class: 's', children: 'CR' }))).toBe('<button type="button" class="s">CR<span aria-hidden="true"> ↓</span></button>');
    expect(renderToString(h(SortButton, { onClick: () => {}, class: 's', children: 'CR' }))).toBe('<button type="button" class="s">CR</button>');
  });

  it('renders a closed popover as its button, naming the dialog it opens', () => {
    const html = renderToString(h(Popover, { id: 'f', label: 'Size', class: 'w', buttonClass: 'b', active: true, trigger: 'Size', children: 'Body' }));
    expect(html).toBe('<div class="w"><button type="button" class="b" aria-expanded="false" aria-controls="f-popover" data-active="true">Size</button></div>');
  });

  it('renders a callout with and without a title, and a read-aloud one', () => {
    expect(renderToString(h(Callout, { title: 'At higher levels' }, h('p', null, 'More damage.')))).toBe(
      '<div class="callout"><p class="callout__title">At higher levels</p><div class="callout__body"><p>More damage.</p></div></div>',
    );
    expect(renderToString(h(Callout, {}, 'Plain note.'))).toBe('<div class="callout"><div class="callout__body">Plain note.</div></div>');
    expect(renderToString(h(Callout, { variant: 'read-aloud' }, 'Read this.'))).toBe(
      '<div class="callout callout--read-aloud"><div class="callout__body">Read this.</div></div>',
    );
  });
  it('renders a slider: its label, its range input, and its ticks', () => {
    const html = renderToString(h(Slider, { id: 'lvl', label: 'Level', min: 1, max: 20, value: 5, ticks: [1, 10, 20] }));
    const ticks = [1, 10, 20].map((tick) => `<span style="inset-inline-start:${markerPosition(tick, 1, 20)};">${tick}</span>`).join('');
    expect(html).toBe(
      `<div class="slider"><label class="slider__label" for="lvl">Level</label><div class="slider__control"><input id="lvl" class="slider__input" type="range" min="1" max="20" value="5"/><div class="slider__ticks" data-numeric="true" aria-hidden="true">${ticks}</div></div></div>`,
    );
  });

  it('leaves text ticks distributed in their supplied order', () => {
    const html = renderToString(h(Slider, { id: 'pace', label: 'Pace', min: 0, max: 1, value: 0, ticks: ['Slow', 'Fast'] }));
    expect(html).toContain('<div class="slider__ticks" aria-hidden="true"><span>Slow</span><span>Fast</span></div>');
  });

  it('renders Tabs.astro with hidden tablist, visible panels, and named slots for no-JS and print', async () => {
    const container = await AstroContainer.create();
    const astro = await container.renderToString(TabsAstro, {
      props: {
        id: 'spell-tabs',
        label: 'Spell levels',
        items: [
          { id: 'c', label: 'Cantrip', count: 4 },
          { id: '1', label: '1', sublabel: 'Level', count: 8 },
        ],
      },
      slots: { 'panel-c': '<p>Acid Splash</p>', 'panel-1': '<p>Magic Missile</p>' },
    });
    expect(astro).toContain('role="tablist" aria-label="Spell levels" hidden');
    expect(astro).toContain('<p class="tabs__fallback-label">Cantrip</p><p>Acid Splash</p>');
    expect(astro).toContain('<p class="tabs__fallback-label">Level · 1</p><p>Magic Missile</p>');
    expect(astro).not.toMatch(/role="tabpanel"[^>]*hidden/);
  });

  it('renders RepeatList items as disclosures with summaries, and reorders and removes them', () => {
    const changes: string[][] = [];
    const list = (items: string[]) => h(RepeatList<string>, { label: 'Actions', noun: 'action', items, summary: (item) => item, render: (item) => `Fields of ${item}`, create: () => 'New', onChange: (next) => changes.push(next) });
    const html = renderToString(list(['Bite', 'Claw']));
    expect(html).toContain('role="group" aria-label="Actions"');
    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html).toContain('<span class="repeat-list__line">Bite</span>');
    expect(html).toContain('aria-label="Move action 1 up"');
    expect(html).toContain('Add action');
    // The tools follow the item's line, each keeping its name.
    const item = html.slice(html.indexOf('<li'), html.indexOf('</li>'));
    expect(item.indexOf('repeat-list__line')).toBeLessThan(item.indexOf('repeat-list__tools'));
    for (const name of ['Move action 1 up', 'Move action 1 down', 'Remove action 1']) expect(item.indexOf(`aria-label="${name}"`)).toBeGreaterThan(item.indexOf('repeat-list__tools'));
    expect(move(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(move(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
  });

  it('fails a create form that builds its own reorderable list', () => {
    const own = (name: string, text: string) => (/Move .*\b(?:up|down)\b/.test(text) ? [`${name} builds a reorderable list`] : []);
    expect(own('x.tsx', '<Button label={`Move action ${i} up`} />')).toEqual(['x.tsx builds a reorderable list']);
    const files = [...sources(join(SRC, 'components/create')), ...sources(join(SRC, 'rulesets/dnd-5e-2024/forms'))];
    expect(files.flatMap((file) => own(relative(SRC, file), readFileSync(file, 'utf8')))).toEqual([]);
  });

  it('renders the Page forms style guide sample with its sheet, margin, and primitives', () => {
    const html = renderToString(h(PageFormDemo, {}));
    expect(html).toContain('class="page-form"');
    expect(html).toContain('class="sheet page-form__sheet"');
    expect(html).toContain('class="page-margin"');
    expect(html).toContain('role="spinbutton"');
    expect(html).toContain('class="page-list-pick"');
    expect(html).toContain('class="page-ability-chips"');
    expect(html).toContain('class="page-entry-list"');
    expect(html).toContain('class="page-rules-data"');
  });
});
