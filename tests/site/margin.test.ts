// @vitest-environment happy-dom
// Detail page margin helpers (docs/site/detail.md#detail-page): body heading extraction ("On this page"),
// link section grouping (rules as term chips, "Rules referenced" / "Mentions", page's source first
// and other sources flagged), and the "Show all <n>" expander.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bodyHeadings, entryContents, initMarginMore } from '#site/lib/detail/detail.ts';
import { hashId, onHashTarget, revealEntryTarget } from '#site/lib/detail/hash-target.ts';
import { initAccordionPrint } from '#site/lib/entries/accordion.ts';
import { isDifferentSource, marginLinkSections } from '#site/lib/detail/margin.ts';
import type { RefGroup, RefTarget } from '#site/lib/entries/ref-groups.ts';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('bodyHeadings (docs/site/detail.md#detail-page)', () => {
  it('assigns section ids to bare h2 headings and reuses existing ids on h2, section, and details', () => {
    const html = [
      '<section class="action-list"><h2 class="statblock-heading">Traits</h2><p>A</p></section>',
      '<details class="accordion" id="section-core-traits"><summary><span class="chevron"></span><h2>Core Traits</h2></summary></details>',
      '<section class="class-section" id="section-features"><h2>Class Features</h2></section>',
      '<section class="entry-detail__lore"><h2 id="lore-heading">Lore</h2></section>',
      '<section><h2>Traits</h2></section>',
    ].join('');
    const { body, headings } = bodyHeadings(html);
    expect(headings).toEqual([
      { id: 'section-traits', label: 'Traits' },
      { id: 'section-core-traits', label: 'Core Traits' },
      { id: 'section-features', label: 'Class Features' },
      { id: 'lore-heading', label: 'Lore' },
      { id: 'section-traits-2', label: 'Traits' },
    ]);
    expect(body).toContain('<h2 id="section-traits" class="statblock-heading">Traits</h2>');
    expect(body).toContain('<h2 id="section-traits-2">Traits</h2>');
    // Existing accordion/section ids aren't duplicated onto their h2.
    expect(body).toContain('<details class="accordion" id="section-core-traits"><summary><span class="chevron"></span><h2>Core Traits</h2></summary></details>');
    expect(body).toContain('<section class="class-section" id="section-features"><h2>Class Features</h2></section>');
  });
});

describe('entry section navigation', () => {
  it('prints collapsed item references and restores only disclosures the reader left closed', () => {
    document.body.innerHTML = '<details class="accordion ref-list"><summary>Spells</summary><p>DC 15</p></details><details class="accordion" open></details><details></details>';
    initAccordionPrint();
    const states = () => [...document.querySelectorAll('details')].map((el) => el.open);
    window.dispatchEvent(new Event('beforeprint'));
    expect(states()).toEqual([true, true, false]);
    window.dispatchEvent(new Event('afterprint'));
    expect(states()).toEqual([false, true, false]);
  });

  it('keeps a short generated list out and preserves distinct destinations inside a structured one', () => {
    const one = { id: 'section-one', label: 'First' };
    const nested = { id: 'feature', label: 'Feature' };
    const extra = { id: 'section-other', label: 'First' };
    const tree = [{ ...one, children: [nested, { href: '/other/', label: 'Elsewhere' }] }];
    expect(entryContents([one], [])).toEqual([]);
    expect(entryContents([one, nested, extra], tree)).toEqual([...tree, extra]);
  });

  it('accepts encoded ids and treats a malformed hash as an unknown destination', () => {
    const previous = location.hash;
    try {
      location.hash = '#a%20b';
      expect(hashId()).toBe('a b');
      location.hash = '#%a';
      expect(hashId()).toBe('');
    } finally {
      location.hash = previous;
    }
  });

  it('leaves a repeated skip link to the browser while opening a repeated entry target', () => {
    document.body.innerHTML = '<a href="#main">Skip</a><main id="main"><article><a href="#feature">Jump</a><details id="feature"><summary>Feature</summary></details></article></main>';
    const entry = document.querySelector('article')!;
    const feature = document.querySelector('details')!;
    const previous = location.hash;
    const activate = (hash: string) => {
      history.replaceState(null, '', hash);
      let cancelled: boolean | undefined;
      document.addEventListener('click', (event) => {
        cancelled = event.defaultPrevented;
        event.preventDefault(); // Do not actually navigate this test document.
      }, { once: true });
      document.querySelector<HTMLAnchorElement>(`[href="${hash}"]`)!.click();
      return cancelled;
    };
    try {
      onHashTarget((id) => revealEntryTarget(entry, id), { again: true });
      expect(activate('#main')).toBe(false);
      activate('#feature');
      expect(feature.open).toBe(true);
    } finally {
      history.replaceState(null, '', previous || location.pathname);
    }
  });

  it('reopens a nested destination on a repeated jump and moves the current marker on a change', () => {
    document.body.innerHTML = `<nav class="page-contents"><a href="#first">A</a><a href="#second">B</a></nav>
      <details><summary>Group</summary><details id="first"><summary>A</summary></details></details><h2 id="second">B</h2>`;
    const first = document.querySelector<HTMLDetailsElement>('#first')!;
    const scroll = vi.spyOn(first, 'scrollIntoView');
    const current = () => document.querySelector('[aria-current="location"]')?.getAttribute('href');
    for (let i = 0; i < 2; i++) {
      first.open = false;
      revealEntryTarget(document.body, 'first');
      expect(first.open).toBe(true);
      expect(first.closest('details[open]')?.parentElement?.hasAttribute('open')).toBe(true);
      expect(current()).toBe('#first');
    }
    expect(scroll).toHaveBeenCalledTimes(2);
    revealEntryTarget(document.body, 'second');
    expect(current()).toBe('#second');
    revealEntryTarget(document.body, '');
    expect(current()).toBeUndefined();
  });
});

describe('marginLinkSections (docs/site/detail.md#detail-page)', () => {
  const srd = { sourceKey: 'srd', official: true };
  const hbA = { sourceKey: 'hb-a', official: false };
  const ruleTarget = (id: string, name: string): RefTarget => ({
    type: 'glossary',
    name,
    path: `dnd-5e-2024/rules/glossary/#glossary-${id}`,
    official: true,
    rule: true,
  });
  const entryTarget = (
    id: string,
    name: string,
    sourceKey: string,
    sourceName: string,
    official: boolean,
    type: string = 'spell',
  ): RefTarget => ({
    type,
    name,
    path: `dnd-5e-2024/${type}/${id}/`,
    official,
    keyLine: 'Level 1 · Evocation',
    sourceKey,
    sourceName,
  });

  it('splits the generic forward References label into Rules referenced (chips) and Mentions (entry rows)', () => {
    const forward: RefGroup[] = [
      {
        label: 'References',
        targets: [
          ruleTarget('disadvantage', 'Disadvantage'),
          entryTarget('frost-lance', 'Frost Lance', 'hb-a', 'Homebrew A', false),
          ruleTarget('concentration', 'Concentration'),
        ],
      },
      {
        label: 'Casts',
        targets: [entryTarget('fireball', 'Fireball', 'srd', 'SRD 5.2', true)],
      },
    ];
    const sections = marginLinkSections(forward, [], srd, 'References');
    expect(sections.map((s) => ({ label: s.label, rules: s.rules.map((r) => r.name), entries: s.entries.map((e) => e.name) }))).toEqual([
      { label: 'Rules referenced', rules: ['Disadvantage', 'Concentration'], entries: [] },
      { label: 'Mentions', rules: [], entries: ['Frost Lance'] },
      { label: 'Casts', rules: [], entries: ['Fireball'] },
    ]);
  });

  it('orders the page’s own source first within each label and flags targets from other sources', () => {
    const hbSpell1 = entryTarget('frost-lance', 'Frost Lance', 'hb-a', 'Homebrew A', false);
    const srdSpell = entryTarget('fireball', 'Fireball', 'srd', 'SRD 5.2', true);
    const hbSpell2 = entryTarget('blood-bolt', 'Blood Bolt', 'hb-b', 'Homebrew B', false);

    // On an official SRD page: SRD first, then homebrew entries flagged as different source.
    const onSrd = marginLinkSections([], [{ label: 'Spells', targets: [hbSpell1, srdSpell, hbSpell2] }], srd, 'References');
    expect(onSrd[0]!.entries.map((e) => e.name)).toEqual(['Fireball', 'Frost Lance', 'Blood Bolt']);
    expect(onSrd[0]!.entries.map((e) => isDifferentSource(e, srd))).toEqual([false, true, true]);

    // On a Homebrew A page: Homebrew A first, then SRD (official) and Homebrew B (different homebrew source) flagged.
    const onHbA = marginLinkSections([], [{ label: 'Spells', targets: [srdSpell, hbSpell2, hbSpell1] }], hbA, 'References');
    expect(onHbA[0]!.entries.map((e) => e.name)).toEqual(['Frost Lance', 'Fireball', 'Blood Bolt']);
    expect(onHbA[0]!.entries.map((e) => isDifferentSource(e, hbA))).toEqual([false, true, true]);
  });

  it('sorts merged targets within each source and keeps distinct anchor paths', () => {
    const late = entryTarget('a', 'Zed', 'srd', 'SRD', true);
    const early = { ...late, name: 'Ada', path: late.path + '#ada' };
    const elsewhere = entryTarget('b', 'Bee', 'hb-a', 'Homebrew A', false);
    const result = marginLinkSections([{ label: 'Spells', targets: [late, elsewhere] }], [{ label: 'Spells', targets: [early, late] }], srd);
    expect(result[0]?.entries).toEqual([early, late, elsewhere]);
  });

  it('merges duplicate Classes sections from forward and back refs in source-first order', () => {
    const wizard = entryTarget('wizard', 'Wizard', 'srd', 'SRD 5.2', true, 'class');
    const sorcerer = entryTarget('sorcerer', 'Sorcerer', 'srd', 'SRD 5.2', true, 'class');
    const hbClass = entryTarget('mystic', 'Mystic', 'hb-a', 'Homebrew A', false, 'class');
    const sections = marginLinkSections(
      [{ label: 'Classes', targets: [sorcerer, wizard] }],
      [{ label: 'Classes', targets: [hbClass, wizard] }],
      hbA,
      'References',
    );
    expect(sections).toHaveLength(1);
    expect(sections[0]!.label).toBe('Classes');
    expect(sections[0]!.entries.map((e) => e.name)).toEqual(['Mystic', 'Sorcerer', 'Wizard']);
  });

  it('consolidates multi-category back-refs across Cast by and Referenced by into a tabbed Referenced by section', () => {
    const dragon = entryTarget('adult-red-dragon', 'Adult Red Dragon', 'srd', 'SRD 5.2', true, 'creature');
    const hbMage = entryTarget('ash-mage', 'Ash Mage', 'hb-a', 'Homebrew A', false, 'creature');
    const wand = entryTarget('wand-of-fire', 'Wand of Fire', 'srd', 'SRD 5.2', true, 'item');
    const fiendSpells: RefTarget = {
      type: 'class-feature',
      name: 'Fiend Patron › Fiend Spells',
      path: 'dnd-5e-2024/subclass/fiend-patron/#class-feature-fiend-spells',
      official: true,
      sourceKey: 'srd',
      sourceName: 'SRD 5.2',
    };
    const aldric = entryTarget('aldric', 'Aldric', 'hb-a', 'Homebrew A', false, 'character');
    const ambush = entryTarget('ambush', 'Forge Ambush', 'srd', 'SRD 5.2', true, 'encounter');

    const sections = marginLinkSections(
      [{ label: 'Classes', targets: [entryTarget('wizard', 'Wizard', 'srd', 'SRD 5.2', true, 'class')] }],
      [
        { label: 'Cast by', targets: [hbMage, wand, dragon] },
        { label: 'Referenced by', targets: [ambush, aldric, fiendSpells] },
      ],
      srd,
      'References',
    );
    expect(sections.map((s) => s.label)).toEqual(['Classes', 'Referenced by']);
    const refBy = sections[1]!;
    expect(refBy.entries).toEqual([]);
    expect(refBy.tabs?.map((t) => ({ id: t.id, label: t.label, names: t.entries.map((e) => e.name) }))).toEqual([
      { id: 'creatures', label: 'Creatures', names: ['Adult Red Dragon', 'Ash Mage'] },
      { id: 'magic-items', label: 'Magic Items', names: ['Wand of Fire'] },
      { id: 'character', label: 'Character options', names: ['Fiend Patron › Fiend Spells', 'Aldric'] },
      { id: 'adventures', label: 'Encounters', names: ['Forge Ambush'] },
    ]);
  });

  it('keeps a single-category back-reference section as an untabbed list', () => {
    const wand = entryTarget('wand-of-frost-lances', 'Wand of Frost Lances', 'hb-a', 'Homebrew A', false, 'item');
    const sections = marginLinkSections([], [{ label: 'Cast by', targets: [wand] }], hbA, 'References');
    expect(sections).toHaveLength(1);
    expect(sections[0]!.label).toBe('Cast by');
    expect(sections[0]!.tabs).toBeUndefined();
    expect(sections[0]!.entries.map((e) => e.name)).toEqual(['Wand of Frost Lances']);
  });

  it('tabs Required by across multiple entry categories while keeping its label and source-first order, and renders Affects as rule chips', () => {
    const travel = ruleTarget('travel', 'Travel');
    const hexCrawl = entryTarget('3d6-hex-crawl', '3D6 Hex Crawl', 'hb-a', 'Homebrew A', false, 'variant-rule');
    const stalker = entryTarget('frost-stalker', 'Frost Stalker', 'hb-b', 'Homebrew B', false, 'creature');
    const ambush = entryTarget('blizzard-ambush', 'Blizzard Ambush', 'hb-a', 'Homebrew A', false, 'encounter');
    const hexMap = entryTarget('whispering-pines', 'Whispering Pines', 'hb-a', 'Homebrew A', false, 'map');

    const sections = marginLinkSections(
      [
        { label: 'Affects', targets: [travel] },
        { label: 'Requires', targets: [hexCrawl] },
      ],
      [{ label: 'Required by', targets: [stalker, ambush, hexMap] }],
      hbA,
      'References',
    );
    expect(sections.map((s) => s.label)).toEqual(['Affects', 'Requires', 'Required by']);
    expect(sections[0]!.rules.map((r) => r.name)).toEqual(['Travel']);
    expect(sections[1]!.entries.map((e) => isDifferentSource(e, hbA))).toEqual([false]);
    const requiredBy = sections[2]!;
    expect(requiredBy.entries).toEqual([]);
    expect(requiredBy.tabs?.map((t) => ({ id: t.id, label: t.label, names: t.entries.map((e) => e.name) }))).toEqual([
      { id: 'creatures', label: 'Creatures', names: ['Frost Stalker'] },
      { id: 'adventures', label: 'Adventures', names: ['Blizzard Ambush', 'Whispering Pines'] },
    ]);
    expect(isDifferentSource(requiredBy.tabs![0]!.entries[0]!, hbA)).toBe(true);
    expect(requiredBy.tabs![1]!.entries.map((e) => isDifferentSource(e, hbA))).toEqual([false, false]);
  });
});

describe('initMarginMore (docs/site/detail.md#detail-page)', () => {
  it('hides overflow rows and shows Show all on init, then reveals all rows and focuses the first revealed link on click', () => {
    document.body.innerHTML = `
      <aside class="entry-margin">
        <section class="entry-margin__section">
          <ul class="entry-rows">
            <li class="entry-row"><a href="/a/">A</a></li>
            <li class="entry-row" data-overflow><a href="/b/">B</a></li>
            <li class="entry-row" data-overflow><a href="/c/">C</a></li>
          </ul>
          <button type="button" class="button button--link entry-margin__more" data-margin-more hidden>Show all 3</button>
        </section>
      </aside>`;
    const margin = document.querySelector<HTMLElement>('.entry-margin')!;
    const rows = [...margin.querySelectorAll<HTMLLIElement>('.entry-row')];
    const more = margin.querySelector<HTMLButtonElement>('[data-margin-more]')!;

    initMarginMore(margin);
    expect(rows[0]!.hidden).toBe(false);
    expect(rows[1]!.hidden).toBe(true);
    expect(rows[2]!.hidden).toBe(true);
    expect(more.hidden).toBe(false);

    more.click();
    expect(rows[1]!.hidden).toBe(false);
    expect(rows[2]!.hidden).toBe(false);
    expect(more.hidden).toBe(true);
    expect(document.activeElement).toBe(rows[1]!.querySelector('a'));
  });

  it('expands only the active tabpanel when Show all is clicked inside tabbed margin sections', () => {
    document.body.innerHTML = `
      <aside class="entry-margin">
        <section class="entry-margin__section">
          <div class="tabs" data-tabs>
            <div role="tabpanel" id="panel-creatures">
              <ul class="entry-rows">
                <li class="entry-row"><a href="/c1/">C1</a></li>
                <li class="entry-row" data-overflow><a href="/c2/">C2</a></li>
              </ul>
              <button type="button" class="button button--link entry-margin__more" data-margin-more hidden>Show all 2</button>
            </div>
            <div role="tabpanel" id="panel-items" hidden>
              <ul class="entry-rows">
                <li class="entry-row"><a href="/i1/">I1</a></li>
                <li class="entry-row" data-overflow><a href="/i2/">I2</a></li>
              </ul>
              <button type="button" class="button button--link entry-margin__more" data-margin-more hidden>Show all 2</button>
            </div>
          </div>
        </section>
      </aside>`;
    const margin = document.querySelector<HTMLElement>('.entry-margin')!;
    const creaturesPanel = margin.querySelector<HTMLElement>('#panel-creatures')!;
    const itemsPanel = margin.querySelector<HTMLElement>('#panel-items')!;
    const cOverflow = creaturesPanel.querySelector<HTMLLIElement>('[data-overflow]')!;
    const iOverflow = itemsPanel.querySelector<HTMLLIElement>('[data-overflow]')!;
    const cMore = creaturesPanel.querySelector<HTMLButtonElement>('[data-margin-more]')!;
    const iMore = itemsPanel.querySelector<HTMLButtonElement>('[data-margin-more]')!;

    initMarginMore(margin);
    expect(cOverflow.hidden).toBe(true);
    expect(iOverflow.hidden).toBe(true);
    expect(cMore.hidden).toBe(false);
    expect(iMore.hidden).toBe(false);

    cMore.click();
    expect(cOverflow.hidden).toBe(false);
    expect(cMore.hidden).toBe(true);
    expect(document.activeElement).toBe(cOverflow.querySelector('a'));
    // Second tab stays collapsed until its own Show all is clicked.
    expect(iOverflow.hidden).toBe(true);
    expect(iMore.hidden).toBe(false);
  });
});

describe('buildMarginIndex component targets (docs/site/detail.md#detail-page)', () => {
  it('records each component target with its parent type so margin rows take the parent accent', async () => {
    const { buildMarginIndex } = await import('#site/lib/detail/margin.ts');
    const { loadLibrary } = await import('#site/lib/data/library.ts');
    const registryJson = (await import('#config/types.json', { with: { type: 'json' } })).default;
    const { fixtureLibrary } = await import('#tests/support/library-fixtures.ts');
    const lib = await fixtureLibrary();
    const subclassFeature = {
      ruleset: 'dnd-5e-2024',
      author: 'publisher',
      type: 'class-feature',
      id: 'evoker-sculpt',
      name: 'Sculpt Spells',
      stats: { levels: [3], text: 'Protect allies.' },
      meta: { createdAt: '2026-11-01', source: { kind: 'official' } },
    };
    const subclass = {
      ruleset: 'dnd-5e-2024',
      author: 'publisher',
      type: 'subclass',
      id: 'evoker',
      name: 'Evoker',
      summary: 'Master of evocation.',
      stats: { class: { ref: 'class/sorcerer' }, tagline: 'Evoke', text: 'Master evocation.', features: [{ ref: 'class-feature/evoker-sculpt' }] },
      meta: { createdAt: '2026-11-01', source: { kind: 'official' } },
    };
    const rawEntries = [
      ...lib.all.map((l) => l.entry),
      ...lib.all.flatMap((l) => (l.components ?? []).map((c) => c.entry)),
      subclass,
      subclassFeature,
    ];
    const all = loadLibrary(rawEntries as never[]);
    const index = buildMarginIndex(all, [], registryJson as never);
    expect(index.targets.get('class-feature/sorcerer-spellcasting')).toMatchObject({
      type: 'class',
      name: 'Sorcerer › Spellcasting',
      path: 'dnd-5e-2024/class/sorcerer/#class-feature-sorcerer-spellcasting',
    });
    expect(index.targets.get('class-feature/evoker-sculpt')).toMatchObject({
      type: 'subclass',
      name: 'Evoker › Sculpt Spells',
      path: 'dnd-5e-2024/subclass/evoker/#class-feature-evoker-sculpt',
    });
  });
});
