// The shared interaction components (docs/styling.md#shared-components): every page builds its
// disclosures, buttons, checkboxes, dialogs, and card links through the components in
// site/src/components/shared/, so each pattern has one look and one behavior. The scan fails when a
// page or component outside that folder builds one of its own.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { createContainer } from './container.ts';
import Button from '../../site/src/components/shared/Button.tsx';
import ButtonAstro from '../../site/src/components/shared/Button.astro';
import CardLink, { linkedCard } from '../../site/src/components/shared/CardLink.tsx';
import { Details, DisclosureButton } from '../../site/src/components/shared/Disclosure.tsx';
import DisclosureAstro from '../../site/src/components/shared/Disclosure.astro';
import SourceBand from '../../site/src/components/shared/SourceBand.tsx';
import SourceBandAstro from '../../site/src/components/shared/SourceBand.astro';
import EntryRow from '../../site/src/components/shared/EntryRow.astro';
import EntryRowPreact from '../../site/src/components/shared/EntryRow.tsx';
import Dialog from '../../site/src/components/shared/Dialog.tsx';
import PanelHead from '../../site/src/components/shared/PanelHead.tsx';
import SectionHeading from '../../site/src/components/shared/SectionHeading.astro';
import Tag from '../../site/src/components/shared/Tag.tsx';
import Kbd from '../../site/src/components/shared/Kbd.tsx';
import KbdAstro from '../../site/src/components/shared/Kbd.astro';
import Toast from '../../site/src/components/shared/Toast.astro';
import { Chip, PressButton, Segmented, SortButton } from '../../site/src/components/shared/Controls.tsx';
import Popover from '../../site/src/components/shared/Popover.tsx';
import Count from '../../site/src/components/shared/Count.tsx';
import Callout from '../../site/src/components/shared/Callout.tsx';
import CalloutAstro from '../../site/src/components/shared/Callout.astro';
import SegmentedControl from '../../site/src/components/shared/SegmentedControl.tsx';
import SegmentedControlAstro from '../../site/src/components/shared/SegmentedControl.astro';
import Slider from '../../site/src/components/shared/Slider.tsx';
import SliderAstro from '../../site/src/components/shared/Slider.astro';
import Tabs from '../../site/src/components/shared/Tabs.tsx';
import TabsAstro from '../../site/src/components/shared/Tabs.astro';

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
  ['a preview head', /\b(?:preview-pane__(?:top|key|name|close)|hover-preview__(?:eyebrow|title)|palette__preview-(?:eyebrow|title)|collection__(?:heading|title))\b/],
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
    const ref = renderToString(h(EntryRowPreact, { variant: 'ref', html: '2 <a href="/x/">Ogre</a>' }));
    expect(ref).toBe('<li class="entry-row entry-row--ref"><span><!--$-->2 <a href="/x/">Ogre</a></span></li>'.replace('<!--$-->', ''));
    const option = renderToString(h(EntryRowPreact, { variant: 'option', id: 'o1', href: '/x/', name: 'Ogre', query: 'og', keyLine: 'Creature', type: 'creature', active: true }));
    expect(option).toContain('role="option"');
    expect(option).toContain('aria-selected="true"');
    expect(option).toContain('<mark class="entry-row__match">Og</mark>re');
    const plain = renderToString(h(EntryRowPreact, { variant: 'option', id: 'o2', name: 'Recent Searches', active: false }));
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

describe('the shared components (docs/styling.md#shared-components)', () => {
  it('renders a button disclosure with its chevron on the left, naming the panel it opens', () => {
    const html = renderToString(h(DisclosureButton, { id: 't', controls: 'p', open: false, onToggle: () => {}, label: 'More' }));
    expect(html).toBe('<button type="button" class="disclosure" id="t" aria-expanded="false" aria-controls="p"><span class="chevron" aria-hidden="true"></span>More</button>');
  });

  it('names an icon-only disclosure for a screen reader and shows only its chevron', () => {
    const html = renderToString(h(DisclosureButton, { controls: 'p', open: true, onToggle: () => {}, label: 'Groups in Evocation', iconOnly: true }));
    expect(html).toBe('<button type="button" class="disclosure disclosure--icon" aria-expanded="true" aria-controls="p" aria-label="Groups in Evocation"><span class="chevron" aria-hidden="true"></span></button>');
  });

  it('renders the same details disclosure from Preact and from Astro', async () => {
    const preact = renderToString(h(Details, { class: 'x', summary: 'More', children: 'Body' }));
    const container = await AstroContainer.create();
    const astro = await container.renderToString(DisclosureAstro, { props: { class: 'x' }, slots: { summary: 'More', default: 'Body' } });
    expect(preact).toBe('<details class="x"><summary class="disclosure"><span class="chevron" aria-hidden="true"></span>More</summary>Body</details>');
    expect(astro).toBe(preact);
  });

  it('renders each button variant, from Preact and from Astro alike', async () => {
    const container = await AstroContainer.create();
    for (const variant of ['primary', 'secondary'] as const) {
      const preact = renderToString(h(Button, { variant, children: 'Go' }));
      expect(preact).toBe(`<button type="button" class="button button--${variant}">Go</button>`);
      expect(await container.renderToString(ButtonAstro, { props: { variant }, slots: { default: 'Go' } })).toBe(preact);
    }
    expect(renderToString(h(Button, { variant: 'icon', label: 'Download', children: '↓' }))).toBe('<button type="button" class="button button--icon" aria-label="Download">↓</button>');
  });

  it('renders a ghost button, with a label as an icon alone, from Preact and from Astro alike', async () => {
    const container = await AstroContainer.create();
    const labelled = renderToString(h(Button, { variant: 'ghost', children: 'Copy link' }));
    expect(labelled).toBe('<button type="button" class="button button--ghost">Copy link</button>');
    expect(await container.renderToString(ButtonAstro, { props: { variant: 'ghost' }, slots: { default: 'Copy link' } })).toBe(labelled);
    const icon = renderToString(h(Button, { variant: 'ghost', label: 'Contents', children: '≡' }));
    expect(icon).toBe('<button type="button" class="button button--ghost button--icon" aria-label="Contents">≡</button>');
    expect(await container.renderToString(ButtonAstro, { props: { variant: 'ghost', label: 'Contents' }, slots: { default: '≡' } })).toBe(icon);
  });

  it('renders a Count as a pill or plain, marking zero and completing the number for a screen reader', () => {
    expect(renderToString(h(Count, { value: 3 }))).toBe('<span class="count count--pill">3</span>');
    expect(renderToString(h(Count, { value: 0 }))).toBe('<span class="count count--pill" data-count="0">0</span>');
    expect(renderToString(h(Count, { value: 12, variant: 'plain', hint: 'entries' }))).toBe('<span class="count count--plain">12<span class="visually-hidden"> entries</span></span>');
  });

  it('renders a count badge after a button’s content, from Preact and from Astro alike, marking a zero count', async () => {
    const container = await createContainer();
    for (const count of [3, 0]) {
      const preact = renderToString(h(Button, { variant: 'primary', count, children: 'Collection' }));
      expect(preact).toBe(`<button type="button" class="button button--primary">Collection<span class="count count--pill"${count === 0 ? ' data-count="0"' : ''}>${count}</span></button>`);
      expect(await container.renderToString(ButtonAstro, { props: { variant: 'primary', count }, slots: { default: 'Collection' } })).toBe(preact);
    }
  });

  it('renders a pressed primary button with aria-pressed', () => {
    expect(renderToString(h(Button, { variant: 'primary', 'aria-pressed': true, children: 'In collection' }))).toBe(
      '<button type="button" class="button button--primary" aria-pressed="true">In collection</button>',
    );
  });

  it('renders a keyboard hint, from Preact and from Astro alike', async () => {
    const container = await AstroContainer.create();
    const preact = renderToString(h(Kbd, { children: 'Esc' }));
    expect(preact).toBe('<kbd class="kbd">Esc</kbd>');
    expect(await container.renderToString(KbdAstro, { slots: { default: 'Esc' } })).toBe(preact);
  });

  it('renders the toast as one polite status region, and its style guide sample as no live region', async () => {
    const container = await AstroContainer.create();
    expect(await container.renderToString(Toast)).toBe('<div id="toast" class="toast" role="status" aria-live="polite" aria-atomic="true"></div>');
    expect(await container.renderToString(Toast, { props: { sample: 'Link copied' } })).toBe('<p class="toast toast--sample">Link copied</p>');
  });

  it('marks a card link and the card it covers', () => {
    expect(linkedCard).toBe('linked-card');
    expect(renderToString(h(CardLink, { href: '/x/', children: 'Name' }))).toBe('<a class="card-link" href="/x/">Name</a>');
  });

  it('renders the same source band from Preact and Astro, official in green and homebrew in brown, with a solid status tag, linking to its source page', async () => {
    const container = await createContainer();
    const official = { official: true, name: 'SRD 5.2', author: 'Wizards of the Coast', path: 'dnd-5e-2024/sources/srd-5-2/' };
    const preact = renderToString(h(SourceBand, { band: official, href: '/dnd-5e-2024/sources/srd-5-2/' }));
    expect(preact).toBe(
      '<a class="source-band source-band--official" href="/dnd-5e-2024/sources/srd-5-2/"><span class="tag tag--status tag--official tag--solid">Official</span><span class="source-band__name">SRD 5.2</span><span class="source-band__by">by Wizards of the Coast</span></a>',
    );
    expect(await container.renderToString(SourceBandAstro, { props: { band: official } })).toBe(preact);
    const homebrew = { official: false, name: 'Uncollected homebrew', author: 'bardic-inspiration', path: 'dnd-5e-2024/sources/uncollected-bardic-inspiration/' };
    const brown = renderToString(h(SourceBand, { band: homebrew, href: '/dnd-5e-2024/sources/uncollected-bardic-inspiration/' }));
    expect(brown).toContain('class="source-band source-band--homebrew"');
    expect(brown).toContain('<span class="tag tag--status tag--homebrew tag--solid">Homebrew</span>');
    expect(await container.renderToString(SourceBandAstro, { props: { band: homebrew } })).toBe(brown);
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

  it('renders an entry row: its name, its key line, and its second line, in its type’s accent', async () => {
    const container = await AstroContainer.create();
    expect(await container.renderToString(EntryRow, { props: { href: '/a/', name: 'Aboleth', keyLine: 'CR 10 · Aberration' } })).toBe(
      '<li class="entry-row"><a href="/a/"><span class="entry-row__name">Aboleth</span><span class="entry-row__key">CR 10 · Aberration</span></a></li>',
    );
    expect(await container.renderToString(EntryRow, { props: { href: '/b/', name: 'Aldric', keyLine: 'Wizard 6', line: 'Uncollected homebrew · bardic-inspiration', type: 'character' } })).toBe(
      '<li class="entry-row" data-type="character"><a href="/b/"><span class="entry-row__name">Aldric</span><span class="entry-row__key">Wizard 6</span><span class="entry-row__line">Uncollected homebrew · bardic-inspiration</span></a></li>',
    );
  });

  it('renders the same entry row from Preact and from Astro, including cross-source tagging, overflow, and Preact actions', async () => {
    const container = await createContainer();
    const props = { href: '/b/', name: 'Aldric', keyLine: 'Wizard 6', line: 'Uncollected homebrew', type: 'character' };
    expect(renderToString(h(EntryRowPreact, props))).toBe(await container.renderToString(EntryRow, { props }));
    const cross = { href: '/c/', name: 'Bramble Scale Mail', keyLine: 'Uncommon Armor', type: 'item', source: { official: false, name: 'Bardic Compendium' }, overflow: true };
    const crossHtml = renderToString(h(EntryRowPreact, cross));
    expect(crossHtml).toBe(
      '<li class="entry-row entry-row--homebrew" data-type="item" data-overflow><a href="/c/"><span class="entry-row__name">Bramble Scale Mail</span><span class="entry-row__key">Uncommon Armor</span><span class="entry-row__line entry-row__source"><span class="tag tag--status tag--homebrew">Homebrew</span><span>Bardic Compendium</span></span></a></li>',
    );
    expect(await container.renderToString(EntryRow, { props: cross })).toBe(crossHtml);
    expect(renderToString(h(EntryRowPreact, { href: '/a/', name: 'Aboleth', action: h(Button, { variant: 'icon', label: 'Remove Aboleth', children: '×' }) }))).toBe(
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
    const css = readFileSync(join(SRC, 'components/shared/shared.css'), 'utf8');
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

  it('renders a pressed button, active while it is pressed', () => {
    expect(renderToString(h(PressButton, { pressed: true, onChange: () => {}, class: 'x', children: 'Ritual' }))).toBe('<button type="button" class="x" aria-pressed="true" data-active="true">Ritual</button>');
    expect(renderToString(h(PressButton, { pressed: false, onChange: () => {}, class: 'x', children: 'Ritual' }))).toBe('<button type="button" class="x" aria-pressed="false">Ritual</button>');
  });

  it('renders a segmented control as a named group with its choice pressed', () => {
    const html = renderToString(h(Segmented, { label: 'Layout', value: 'b', onChange: () => {}, options: [{ value: 'a', children: 'A' }, { value: 'b', children: 'B' }] }));
    expect(html).toBe('<div class="segmented" role="group" aria-label="Layout"><button type="button" class="segmented__option" aria-pressed="false">A</button><button type="button" class="segmented__option" aria-pressed="true">B</button></div>');
  });

  it('renders a sort button with its direction’s arrow only while its column is the sort', () => {
    expect(renderToString(h(SortButton, { direction: 'desc', onClick: () => {}, class: 's', children: 'CR' }))).toBe('<button type="button" class="s">CR<span aria-hidden="true"> ↓</span></button>');
    expect(renderToString(h(SortButton, { onClick: () => {}, class: 's', children: 'CR' }))).toBe('<button type="button" class="s">CR</button>');
  });

  it('renders a closed popover as its button, naming the dialog it opens', () => {
    const html = renderToString(h(Popover, { id: 'f', label: 'Size', class: 'w', buttonClass: 'b', active: true, trigger: 'Size', children: 'Body' }));
    expect(html).toBe('<div class="w"><button type="button" class="b" aria-expanded="false" aria-controls="f-popover" data-active="true">Size</button></div>');
  });

  it('renders the same segmented control from Preact and from Astro', async () => {
    const container = await AstroContainer.create();
    const preact = renderToString(
      h(SegmentedControl, {
        label: 'Magic',
        value: 'full',
        options: [
          { value: 'any', children: 'Any' },
          { value: 'full', children: 'Full' },
        ],
      }),
    );
    const astro = await container.renderToString(SegmentedControlAstro, {
      props: {
        label: 'Magic',
        value: 'full',
        options: [
          { value: 'any', label: 'Any' },
          { value: 'full', label: 'Full' },
        ],
      },
    });
    expect(astro).toBe(preact);
  });

  it('renders the same callout from Preact and from Astro, with and without a title', async () => {
    const container = await AstroContainer.create();
    const titled = renderToString(h(Callout, { title: 'At higher levels', children: h('p', null, 'More damage.') }));
    expect(await container.renderToString(CalloutAstro, { props: { title: 'At higher levels' }, slots: { default: '<p>More damage.</p>' } })).toBe(titled);

    const untitled = renderToString(h(Callout, { children: 'Plain note.' }));
    expect(await container.renderToString(CalloutAstro, { slots: { default: 'Plain note.' } })).toBe(untitled);
  });

  it('renders the same slider from Preact and from Astro', async () => {
    const container = await AstroContainer.create();
    const props = { id: 'lvl', label: 'Level', min: 1, max: 20, value: 5, ticks: [1, 10, 20] };
    const preact = renderToString(h(Slider, props)).replace(/<input([^>]*)\/>/g, '<input$1>');
    expect(await container.renderToString(SliderAstro, { props })).toBe(preact);
  });

  it('renders Tabs in Preact and Tabs.astro with hidden tablist, visible panels, and named slots for no-JS and print', async () => {
    const preact = renderToString(
      h(Tabs, {
        id: 'ref',
        label: 'Referenced by',
        items: [
          { id: 'creatures', label: 'Creatures', count: 5 },
          { id: 'items', label: 'Items', count: 3 },
        ],
        panels: { creatures: 'Dragons', items: 'Wands' },
      }),
    );
    expect(preact).toContain('role="tablist" aria-label="Referenced by"');
    expect(preact).toContain('aria-selected="true" aria-controls="ref-panel-creatures" tabindex="0"');
    expect(preact).toContain('aria-selected="false" aria-controls="ref-panel-items" tabindex="-1"');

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
});
