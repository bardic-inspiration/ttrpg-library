# Repo architecture and organization audit

Audited on `main` at `5d1b79c`, before the v1.3.0 release. The scope is structure, naming, and
placement. Behavior and UX stay as they are. Each finding names the files it rests on, explains
the web-dev practice behind it in a short **Why it matters** note, and ends with a recommendation.
The note is there because you said you're learning as we go.

This file is a working draft for this session. It isn't committed.

---

## 1. Summary

The foundations are strong. The data model is file based, and the ruleset modules, schemas,
validation, CI lanes, and docs show real discipline. Most of the mess sits in two places:

1. **The boundaries between `site/`, `scripts/`, and `lib/` leak.** The site imports the
   validator and the index builder, and the scripts import site code. The rule for what goes in
   `lib/` versus `site/src/lib/` isn't clear.
2. **`site/src/` grew by accretion.** `site/src/lib/` is 75 flat files. `shared.css` is 1,763
   lines. Seven components exist twice, once in Astro and once in Preact. Several concepts have
   two names (cart and Collection, palette and search), and some names cover several concepts
   ("preview" has four meanings).

Everything else is smaller: the test layout, stale names, docs that outgrew their own size rule,
and one real release blocker (§3.11, the missing license files).

**Top recommendations, in priority order:**

| # | Recommendation | Why first |
|---|---|---|
| 1 | Add the missing `LICENSE` and `LICENSE-CONTENT` files (owner decision) | The README and docs promise them; GitHub reports the repo as unlicensed |
| 2 | Make dependencies flow one way: `rulesets` and `lib` → `scripts` and `site` | It removes the tangle that makes every later move risky |
| 3 | Settle one name per concept (a glossary) and rename code to match | Cheap, and it makes everything else legible |
| 4 | Give `site/src/lib/` and the stylesheets the same feature folders `components/` already uses | The biggest legibility gain inside the site |
| 5 | Mirror the source layout in `tests/` | You can find a module's tests without searching |
| 6 | Split the oversized docs along the same feature lines | The docs follow the code's shape again |

---

## 2. What's already good (keep it)

These are deliberate, sound choices. The refactor shouldn't disturb them.

- **Files are the database** (`content/<ruleset>/<type>/<id>.json`). Entries are reviewed as
  diffs, and the build is fully static.
- **Ruleset modules** (`rulesets/module.ts` + `rulesets/dnd-5e-2024/`) behind a contract, tested
  against two fixture rulesets. This is the best-organized part of the repo.
- **Schemas in three places for three reasons:** `schemas/` for shared envelopes,
  `rulesets/<r>/schemas/` for each type, and `translators/open5e/open5e.schema.json` for an
  external format. That's principled, not scattered.
- **`config/` for app data, tool configs at the root** (`tsconfig.json`, `vitest.config.ts`,
  `stylelint.config.mjs`). This is the normal convention, because tools look for their config at
  the root.
- **The `scripts/<tool>/cli.ts` + `index.ts` pattern.** The CLI is a thin wrapper, and the logic
  is importable and testable.
- **Design tokens and cascade layers** (`styles/tokens/`, `styles/layers.css`), with Stylelint
  forbidding literal values.
- **Component folders by feature** (`gallery/`, `detail/`, `header/`, …), plus `shared/` for the
  design system. This is the right idea; the rest of `site/src` should follow it.
- **Comments cite docs** (`docs/site.md#…`), and the link check keeps the citations alive.

---

## 3. Findings

### 3.1 Dependencies cross between site and scripts

**What I found**

- **Site → scripts.** `scripts/validate/refs.ts` is imported by 8 site files (`exporters/io.ts`,
  `lib/arrangement.ts`, `lib/entry-card.ts`, `RefLinks.astro`, `EncounterPage.astro`,
  `MapPage.astro`, `ModulePage.astro`, `arrangement/thumbnail.ts`). `GalleryIsland.astro`
  imports `scripts/build-index/index`, which pulls in the whole validator with `node:fs`.
  `lib/entry-card.ts` imports `scripts/build-index/facet-path.ts`.
- **Scripts → site.** `scripts/build-index/rules-index.ts` imports 7 `site/src/lib` modules
  (`markdown`, `template`, `generic`, `accordion`, `condition`, `equipment`, `palette`).
  `scripts/pr-summary` imports `site/src/lib/creature.ts` and `format.ts`, and `scripts/import`
  imports `site/src/translators/`.
- **`site/src/translators/`** is used by both the site (export) and a script (import), but it
  lives inside the site.

**Why it matters.** Most codebases arrange code in layers, where lower layers never import
higher ones. When imports run both ways, you can't move or change one side without reading the
other. You also risk pulling Node-only code into a browser bundle by accident. Today it's only
build-time code, so nothing is broken, but nothing prevents it either.

**Recommendation.** Adopt one dependency rule and write it down in `architecture.md`:

```
config/  schemas/  rulesets/        data and ruleset modules
        ↓
lib/                                shared, pure, no Node or browser APIs; used by both sides
        ↓               ↓
scripts/              site/          never import each other
```

- Move `scripts/validate/refs.ts`, `scripts/build-index/facet-path.ts`, and the part of
  `build-index` that `GalleryIsland` needs (`facetValues`) into `lib/`.
- Move `site/src/translators/` to `lib/translators/` (or a top-level `translators/` beside
  `rulesets/`; see Q4).
- Move the pure text composers that the scripts use (`markdown`, `generic`, `template`,
  `format`, and the creature, condition, and equipment wording) to wherever §3.2 settles. The
  scripts then import them from there, not from `site/`.
- Add one test that fails when `site/` imports `scripts/` or the reverse. This is P8, "enforced,
  not by convention", applied to architecture.

### 3.2 Ruleset-specific code lives in generic folders

**What I found.** `docs/architecture.md` says `rulesets/<ruleset>/` holds "everything
ruleset-specific". But 59 site files import `rulesets/dnd-5e-2024/` directly, and 23 of those are
value imports, not just types:

- `site/src/lib/{creature,spell,class,species,feat,item,equipment,gear,weapon,condition,background,character,encounter,module,…}.ts`
- `templates/*Page.astro`, `templates/parts/*`, `gallery/ClassPreview.astro`,
  `gallery/SpellPreview.astro`, and `encounter/DifficultyCalculator.tsx`
- `translators/open5e/*`

Nothing in their path says "this is D&D 5e presentation".

**Why it matters.** Code that is specific to one variant should sit somewhere you can see it. The
rulesets track plans a second published ruleset, and when it lands, someone will have to work out
which of the 75 `site/src/lib` files are generic and which are D&D-only.

**Recommendation.** Group D&D-specific presentation under a ruleset folder. There are two options
(Q1):

- **A. `site/src/rulesets/dnd-5e-2024/`**: its composers (`lib/`), templates, and template parts.
  This is the smallest move, and it keeps Astro components inside the Astro project.
- **B. `rulesets/dnd-5e-2024/site/`**: a ruleset becomes truly one folder (P4: "adding a ruleset
  is adding a folder"), but the Astro components would leave `site/`.

I recommend **A** for this release. Revisit B when the rulesets track is designed.

### 3.3 `site/src/lib/` is 75 flat files

**What I found.** One folder holds several different kinds of module:

| Kind | Examples |
|---|---|
| Entry composers (per type) | `creature.ts`, `spell.ts`, `class.ts` (613 lines), `item.ts`, `weapon.ts` |
| Page models | `landing.ts`, `detail.ts`, `detail-set.ts`, `margin.ts`, `rules-page.ts`, `source-page.ts` |
| Data loading at build time | `library.ts`, `rules.ts`, `landing-load.ts`, `contents-load.ts` |
| Browser behaviors | `accordion.ts`, `drawer.ts`, `toast.ts`, `scrub.ts`, `tabs.ts`, `hash-target.ts`, `copy-link.ts` |
| Features | `cart.ts`, `collection.ts`, `print-run.ts`, `zip.ts`, `palette.ts` (search) |
| One-liners | `fold.ts` (2 lines), `type-key.ts` (3), `url.ts`, `int.ts`, `name-tag.ts`, `fetch-fresh.ts` |

Only `gallery/` has a subfolder.

**Why it matters.** People navigate a codebase by folder before they navigate by file. A useful
rule of thumb: a folder past roughly 15–20 files has stopped telling you anything. "Colocation by
feature" means the gallery's components, logic, and styles sit in parallel folders with the same
name. That is already true for `components/gallery` and `lib/gallery`, but nowhere else.

**Recommendation.** Use the feature names `components/` already has as the folder names in
`lib/`:

```
site/src/lib/
  gallery/        (exists)
  detail/         detail, detail-set, margin, hero-slots, similar
  header/ or search/   palette → search, preview-popover, recent searches
  collection/     cart, collection, print-run, zip, drawer
  rules/          rules, rules-page, rules-list, rules-table, name-tag
  landing/        landing, landing-load, contents, contents-load, source-page
  templates/      template, templates (renamed, see 3.6), stat-block, display, subtitle
  ui/             accordion, tabs, toast, scrub, card-cycle, hash-target, copy-link
  util/           url, fold, int, format, fetch-fresh, type-key   (or fold these into lib/)
```

The D&D composers move per §3.2.

### 3.4 Components

**What I found**

- **Seven Astro and Preact twins** in `shared/`: Button, Disclosure, EntryRow, Kbd, Sheet,
  Slider, and SourceBand. The `icons/` folder adds `Link.astro` and `Link.tsx`. Each pair keeps
  the same markup in two files. `docs/site/components.md` already says "One twin at most… A Preact
  component that needs no client behavior is rendered statically from Astro."
- **`shared/` depends on a feature folder:** `Card.tsx` and `DataTable.tsx` import
  `cart/Bookmark.tsx` and `cart/useCart.ts`, and a shared component imports `shell/TypeBar.astro`.
- **Two `Contents.astro` files:** `shared/Contents.astro` (the table-of-contents component) and
  `shell/Contents.astro` (the sidebar).
- **Loose or misplaced files:** `components/PreviewNotice.astro` sits at the root of
  `components/`. `header/HoverPreview.tsx` isn't header-specific; it is the site-wide rule and
  entry preview. `gallery/ClassPreview.astro` and `SpellPreview.astro` are type-specific.
- **Pages that live in `components/`:** `landing/Landing.astro`, `source/SourcePage.astro`, and
  `rules/RulesPage.astro` are whole pages, while `layouts/` holds one file.

**Why it matters.**

- *Twins.* In Astro, a Preact component used **without** a `client:` directive renders to plain
  HTML at build time and ships no JavaScript. The twin exists only to avoid Preact, so it costs
  you a second copy that can drift (P3), with no benefit at runtime.
- *Shared → feature.* A design system (`shared/`) should depend on nothing app-specific. If it
  does, you can't reuse or test it alone.

**Recommendation.**

1. Collapse each twin into its `.tsx` and render it statically from Astro. Verify with
   `astro build` that the HTML is unchanged.
2. Make `Card` and `DataTable` take a bookmark slot or render prop, so `cart/` plugs into
   `shared/` and not the other way round.
3. Rename `shell/Contents.astro` → `shell/Sidebar.astro`. Its doc already calls it "the contents
   sidebar".
4. Give whole-page components one home: either `components/pages/` or `layouts/`, which would
   hold Base plus the page shells.
5. Move `PreviewNotice` into `shell/` and `HoverPreview` into a `preview/` or `search/` folder.

### 3.5 Styles

**What I found**

- `shared/shared.css` is 1,763 lines covering about 30 components. Some shared components already
  have their own sheet (`card.css`, `media.css`), and most don't.
- Styling lives in three places with no rule between them: `styles/` (global), sibling `.css`
  files (16 of them), and `<style>` blocks in 59 `.astro` files.
- `styles/diagram.css` is map-specific, and `styles/overrides.css` is 7 lines.

**Why it matters.** The usual rule is that a component's styles live next to the component and
carry its name. That way, deleting or renaming a component takes its styles along, and nothing
dies silently in a 1,700-line file. Global styles (reset, tokens, base type, layout, utilities)
are the only exception.

**Recommendation.** Write the rule into `styling.md`:

- `styles/` holds only global layers.
- Each component's styles go either in its own `<style>` block (`.astro`) or in a sibling
  `Name.css` (`.tsx`).

Then split `shared.css` along its existing comment headings: Count, Checkbox, Toggle, Section
heading, Level badge, Entry rows, Segmented, Sheet, Callout, Slider, Tabs, Chips, and so on. Move
`diagram.css` next to the map template. Rename feature sheets to match their component
(`calculator.css` → `DifficultyCalculator.css`) or their folder (`collection.css` once `cart/`
becomes `collection/`). Pick one convention and apply it everywhere.

### 3.6 Naming: one name per concept

**What I found**

| Concept | Names in use | Where |
|---|---|---|
| The Collection drawer | `cart`, `Collection` | `components/cart/`, `cart.ts` + `collection.ts`, `useCart`, `EntryCart`, `CollectionDrawer`; README says "Collection", CHANGELOG says "print cart" |
| Search | `palette`, `search` | `lib/palette.ts` is search (an old "command palette" name); `tests/site/palette.test.ts` tests the **color** palette |
| "Preview" | four meanings | gallery preview pane, hover preview (`preview-popover.ts`), deploy preview `/next/` (`preview.ts`, `PreviewNotice`, `build:preview`), and the `preview/` fragment route |
| A type's list page | `gallery` (code), "Library" (UI) | "library" already means the whole content set, `library.json`, `lib/library-root.ts`, and `site/src/lib/library.ts` |
| Template config | `template.ts` and `templates.ts` | the same folder, one letter apart |
| Track spec tests | `stage-spec.ts` | they check `spec/tracks/`; "stage" is the old SRD-import word |
| Markdown subset tests | `tests/text.test.ts` | next to `tests/lib/text.test.ts`, which tests `lib/text.ts` |
| Fixture rulesets | `originals`, "fixture rulesets" | `tests/originals/`, `tests/fixtures/originals/`, `build:originals`; docs say "fixture rulesets" |

Two more patterns:

- **The same filename at two levels:** `lib/rules.ts` and `site/src/lib/rules.ts`,
  `lib/wording/` and `site/src/lib/wording.ts`, `lib/diagram.ts` and
  `scripts/validate/diagram.ts`, `lib/text.ts` and `scripts/validate/text.ts`.
- **Three diacritic-folding helpers:** `lib/text.ts` `foldDiacritics` (NFKD),
  `site/src/lib/fold.ts` (NFD), and an inline copy in `site/src/lib/rules-list.ts:210`. They
  normalize differently, so search and validation can disagree about whether two names match.

**Why it matters.** A codebase's vocabulary is its documentation. When the UI says "Collection"
and the code says "cart", every reader has to translate, and every search finds half the code.
This is the "ubiquitous language" idea: one term per concept, used in UI copy, code, CSS classes,
tests, and docs.

**Recommendation.** Add a short glossary to `docs/architecture.md#terms` (it already holds
terms), then rename to match:

- `cart` → `collection`
- `palette.ts` → `search.ts`
- deploy preview → `next`, after its URL (`build:next`, `NextNotice`)
- `templates.ts` → `stat-block-configs.ts`
- `stage-spec` → `track-spec`
- `text.test.ts` → `markdown-subset.test.ts`
- `originals` → `fixture-rulesets`, or keep `originals` and use it in the docs too

Replace the three fold helpers with one in `lib/text.ts`. Q2 covers gallery versus Library.

### 3.7 Import paths

**What I found.** 452 imports climb three or more `../`, and 94 climb four
(`'../../../../rulesets/dnd-5e-2024/types.ts'`). About 340 relative imports omit the extension
and about 730 include `.ts`. The `@library/*` path alias exists but is used only for config and
glob imports.

**Why it matters.** Deep relative paths break whenever a file moves, which is exactly what this
refactor does, and they hide which layer an import comes from. Path aliases (`@lib/…`,
`@rulesets/…`, `@site/…`) make imports independent of where the file sits, and they make layer
crossings visible in review.

**Recommendation.** Add aliases for `lib`, `rulesets`, `config`, and `site/src` in both
tsconfigs and the Vite config. Do this **first**, so later moves are just folder renames with
mechanical import updates. Pick one extension style (with `.ts`, as Node ESM requires) and let
the compiler enforce it.

### 3.8 Tests

**What I found**

- 38 files sit at the root of `tests/`, mixing script tests (`validate`, `build-index`, `lane`,
  `links`, `import`), repo meta-tests (`settings`, `issue-forms`, `routines-doc`, `deploy`,
  `portable-scripts`, `repo-names`), and site tests (`ref-token`, `zone-refs`). `tests/site/`
  holds another 56, `tests/lib/` 3, and `tests/rules/` 4.
- Helper modules sit beside the tests (`helpers.ts`, `repo-names.ts`, `stage-spec.ts`,
  `site/container.ts`, `site/library-fixtures.ts`, `rules/fixture.ts`, `originals/fixture.ts`).
- Fixtures come in three shapes: `fixtures/<type>/` (flat), `fixtures/library/valid|broken/…`,
  and `fixtures/originals/`, plus `fixtures/rules/content/…`.

**Why it matters.** "Where is this tested?" should be answerable from the source path alone.
Mirroring is the common convention: `lib/text.ts` → `tests/lib/text.test.ts`.

**Recommendation.**

```
tests/
  lib/  rulesets/  scripts/<tool>/  site/<feature>/  repo/   (meta-tests: settings, templates, docs)
  support/       shared helpers (helpers, container, fixture loaders)
  fixtures/
    entries/<type>/          valid single entries
    invalid/                 (as now)
    libraries/<name>/        whole libraries: valid, broken, rules, fixture-rulesets
    formats/open5e/, import/
```

This touches no test logic. It moves files, updates imports, and updates the `include` globs in
both Vitest configs.

### 3.9 Scripts

**What I found.** The structure is consistent. A few exceptions:

- `generate/gap-cli.ts` is named differently from every other `cli.ts`.
- `serve/` and `browser/` have no CLI; they're helpers for `a11y` and `snapshots`.
- `links` and `lane` run with `node`, and every other script runs with `tsx`.
- `srd-extract/` is the only Python in the repo. Its only caller is the archived `srd-import`
  skill.

**Recommendation.** Rename the folder to `scripts/gap-fill/` with a `cli.ts`, keeping `generate/`
for the defaults. Move `serve/` and `browser/` into `scripts/_shared/` or `scripts/browser/`.
Use one runner (`tsx`) unless the `node` scripts are deliberately dependency-free for the lane
job before `npm ci`. If so, that deserves a one-line comment. Decide whether `srd-extract`
retires with its skill (Q3).

### 3.10 Docs

**What I found**

- `docs/README.md` asks for topic files of about 100–300 lines. `site.md` is 1,853 lines,
  `rulesets.md` 1,413, and `content-model.md` 675.
- The same README says docs never record "a copy or styling choice". `site.md` holds detailed
  visual specs ("Screen look": font sizes, `3px` accent bars, 35% rules) and exact UI strings.
- `architecture.md` lists `LICENSE` and `LICENSE-CONTENT`, which don't exist. `docs/README.md`
  and `AGENTS.md` point to a `v1.3.0` tag that doesn't exist yet.
- The 6 MB `docs/SRD_CC_v5.2.pdf` is a source document, not a doc.

**Why it matters.** Oversized docs stop being read, and then they drift. Visual detail written in
prose is a second copy of what the CSS and the style guide already say, which breaks P3.

**Recommendation.** Split `site.md` into `docs/site/<feature>.md`, using the same feature names
as §3.3. `docs/site/` already exists for `components.md`. Move the visual specs to the
`/styleguide/` page and the tokens, which are the source of truth. Leave a link behind. Split
`rulesets.md` into the module contract and the per-type printing reference. Move the SRD PDF to a
`reference/` folder, or keep it and list it as a reference in the index. Fix the dangling
references as part of the release.

### 3.11 Root and repo hygiene

- **No `LICENSE` or `LICENSE-CONTENT`.** The README promises MIT for code and CC BY 4.0 for
  content, `licensing.md` cites both files, and GitHub's API reports **no license** for the repo.
  Without a LICENSE file, code is legally "all rights reserved" by default, which contradicts
  P9. **This is a release blocker, and it's your call** (AGENTS.md: licensing needs the owner).
- **Issue templates** mix YAML forms (content, import, revise) with Markdown (bug, feature,
  ui-refinement). That's fine if deliberate (forms for routine-parsed issues), but it's worth one
  line in `workflow.md`.
- **`.claude/archive/`** holds an archived skill. That's fine, and `srd-extract` should follow
  the same decision.
- **Two Vitest configs** duplicate the alias setup. One config with two
  [projects](https://vitest.dev/guide/workspace) (`default`, `fixture-rulesets`) would hold it
  once. This is optional.

---

## 4. Proposed target layout (top two levels)

```
config/  schemas/  content/  assets/        unchanged
rulesets/
  module.ts
  dnd-5e-2024/                              unchanged (option B would add site/ here)
lib/                                        shared and pure: scripts and site both import it
  refs.ts  facets.ts  text.ts  rules.ts  site.ts  library-root.ts  licenses.ts  …
  wording/  directives/  translators/open5e/
scripts/<tool>/{cli.ts,index.ts}            never imports site/
site/
  astro.config.mjs
  src/
    pages/                                  routes only, thin
    layouts/                                Base + page shells (Landing, SourcePage, RulesPage)
    components/
      shared/                               design system; imports nothing feature-specific
      shell/  header/  search/  gallery/  detail/  collection/  rules/  landing/
      encounter/  export/  print/  arrangement/
    rulesets/dnd-5e-2024/                   D&D composers, templates, template parts (option A)
    lib/<same feature names>/  lib/ui/  lib/util/
    styles/                                 global layers only
    icons/  assets/  styleguide/
tests/
  lib/  rulesets/  scripts/  site/<feature>/  repo/  support/  fixtures/
docs/
  README.md  architecture.md  content-model.md  rulesets/…  site/<feature>.md  …
reference/SRD_CC_v5.2.pdf                   (optional)
LICENSE  LICENSE-CONTENT                    (new)
```

---

## 5. Decisions I need from you

These touch licensing, contradict a doc, or are a matter of taste:

- **Q1.** Where does D&D-specific site code go: `site/src/rulesets/dnd-5e-2024/` (A, which I
  recommend) or `rulesets/dnd-5e-2024/site/` (B)?
- **Q2.** Should the code name for the type list page be `gallery` (current) or `library`
  (matching the UI)? I lean toward keeping `gallery` in code because "library" is taken, and
  documenting the mapping in the glossary.
- **Q3.** Should `scripts/srd-extract/` (Python) be retired along with its archived skill?
- **Q4.** Should translators move to `lib/translators/` or to a top-level `translators/` beside
  `rulesets/`?
- **Q5.** Should the two license files be added as the README states: MIT for code, CC BY 4.0
  for content?

---

## 6. Suggested PR sequence (input for the spec)

Each step is behavior-neutral and verifiable with `check`, `test`, `validate`, and `build`, plus
an HTML diff of `dist/` before and after for the site moves.

1. **Licenses** (Q5) and the dangling doc references.
2. **Path aliases** and a single import-extension style. No moves yet.
3. **Dependency layers.** Shared code moves into `lib/`, translators move out of `site/`, and a
   layer test is added.
4. **Glossary and renames:** cart → collection, palette → search, preview → next, plus the
   template, stage-spec, and test renames. One fold helper.
5. **`site/src/lib` into feature folders**, and the D&D code into its ruleset folder (Q1).
6. **Components:** collapse the twins, invert `shared` → `cart`, rename the Sidebar, give pages
   one home.
7. **Styles:** split `shared.css` and colocate component styles.
8. **Tests:** mirror the source layout, add `support/`, reshape the fixtures.
9. **Docs:** split `site.md` and `rulesets.md` and move the visual specs out, last, so they
   describe the final layout.

## 7. Considered and not recommended

- **npm workspaces or a monorepo** (`packages/site`, `packages/scripts`). It adds tooling for
  one deployable. Folder layers plus a layer test get the same clarity.
- **Renaming public URLs** (`/preview/`, `/capture/`, `/print/` fragments). P9 asks for stable
  URLs, and Astro has no route groups, so the folders must match the URLs.
- **Moving tool configs into `config/`.** Tools expect their config at the root, and `config/`
  already means app data.
- **Splitting `tokens/components.css`** (805 lines). It is one table of knobs by design.
