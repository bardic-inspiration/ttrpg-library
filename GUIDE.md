# Quick reference

A short orientation for someone new to the site or the repo. It points to
[`docs/`](docs/README.md) for detail and restates none of its rules.

## What this is

A free, static library of D&D 5e content (SRD 5.2) plus original entries, for
DMs at the table or the desk. Production is at
https://library5e.com/. The next build, from
`main`, is at `/next/` on the same site, with a banner saying so.

More: [`README.md`](README.md), [`docs/architecture.md`](docs/architecture.md).

## Using the site

### The pages

| Page | How you get there | What it's for |
|---|---|---|
| Ruleset landing | The site's home, or a ruleset in the sidebar | Entry points: search, the ruleset's types and rules chapters as books on a shelf, bookmarked rules, and its sources |
| Library | A type in the sidebar or on the landing page | A type's list: filters, table or cards, and a preview pane beside them (code name `gallery`) |
| Entry detail | A row or card in the Library, or a link or search result | The entry's sheet, a margin with its references and similar entries, and a pager to its neighbors |
| Rules pages | A chapter in the sidebar | The rules as reference, in list and table views, with Find |
| Source page | A source in the landing page or the detail page's source band | What a source is, who made it, and what it holds |

More: [`docs/site.md`](docs/site.md) and the pages' docs in
[`docs/site/`](docs/site/shell.md).

### Search

The field in the top bar and on the landing page searches the current page's
scope. Press `/` or Ctrl/⌘ K to jump into it. It remembers Recent Searches,
and hovering a link to a rule or an entry shows a preview.

More: [`docs/site/search.md`](docs/site/search.md).

### The Collection

Bookmark an entry from a card, a row, or its own page, then open the drawer
(the Collection button in the top bar) to print what you saved or download it.
Downloads are JSON and PNG, plus Open5e for the types that map to it. Which
types each format covers is in the export doc. Your Collection stays in your
browser.

More: [`docs/site/collection.md`](docs/site/collection.md),
[`docs/export.md`](docs/export.md).

### Official and homebrew

Each entry's source band shows where it comes from. An **Official** tag marks
SRD 5.2 entries, reproduced as published. A **Homebrew** tag marks original
entries and entries from other authors, kept separate from the SRD.

More: [`docs/site/detail.md`](docs/site/detail.md),
[`docs/licensing.md`](docs/licensing.md).

### Asking for content

Open an issue from one of the forms: a **content request** for new entries, an
**import request** for Creative Commons homebrew from a file, or a **revise
request** for entries already merged. A routine picks it up and opens a PR. The
owner reviews and merges it, and review comments on the PR go back to the
routine.

More: [`docs/generation.md`](docs/generation.md).

## Finding your way around the repo

### Folder map

| Folder | What's in it |
|---|---|
| `content/` | The entries, one JSON file each: `content/<ruleset>/<type>/<id>.json` |
| `assets/` | Art for entries |
| `rulesets/` | Ruleset modules: derived values, tokens, and rules data for each game system |
| `config/` | The type registry and the defaults, export, blocklist, and license settings |
| `schemas/` | JSON Schemas for entries and rules data |
| `lib/` | Code the scripts and the site share, translators included |
| `scripts/` | The validator, index builder, CI helpers, and routine tooling |
| `site/` | The Astro site |
| `tests/` | Tests, mirroring the source folders, with fixtures |
| `docs/` | Reference docs for developers |
| `spec/` | Designs not built yet |
| `.agents/` | The PR policy and this project's skills |
| `.claude/` | Session settings |
| `.github/` | Workflows, issue forms, and PR templates |
| `site/src/pages/` | Routes |
| `site/src/layouts/` | Page layouts |
| `site/src/components/` | UI components, by feature |
| `site/src/lib/` | Site code, by feature |
| `site/src/rulesets/` | Presentation for one ruleset: page templates, arrangements, previews |
| `site/src/styles/` | Global styles and design tokens |
| `site/src/exporters/` | Print, PNG, JSON, and Open5e export |
| `site/src/icons/` | Icons |
| `site/src/styleguide/` | The dev-only style guide page, `/styleguide/` |

More: [`docs/architecture.md`](docs/architecture.md#repository-layout).

### How the pieces fit

```
issue ─► routine PR ─► CI ─► merge to main ─► /next/ ─► release tag ─► production
```

Code flows one way: `rulesets/` and `lib/` are the core, and `scripts/` and
`site/` build on them. `scripts/` and `site/` never import each other, and a
test checks it.

More: [`docs/architecture.md`](docs/architecture.md#pipeline).

### I want to…

| Goal | Start here |
|---|---|
| Look something up in the code | The [glossary](docs/architecture.md#terms) |
| Request or fix an entry | An issue form, as above |
| Change how something looks | [`docs/styling.md`](docs/styling.md) and the `/styleguide/` page |
| Change a page | The matching doc in [`docs/site/`](docs/site/shell.md) |
| Add a type or a ruleset | "Extending" in [`docs/rulesets.md`](docs/rulesets.md#extending) |
| Add a filter or a template | "Extending" in [`docs/site.md`](docs/site.md#extending) |
| Add an exporter | "Extending" in [`docs/export.md`](docs/export.md#extending) |
| Fix a bug | Write a failing test first ([`AGENTS.md`](AGENTS.md)) |
| Run the site locally | `npm ci`, then `npm run dev` |

### Everyday commands

| Command | Does |
|---|---|
| `npm ci` | Install dependencies |
| `npm run dev` | Run the site locally |
| `npm test` | Run the unit tests |
| `npm run validate` | Validate every entry |
| `npm run build` | Build the index and the site |
| `npm run check` | Types, `astro check`, Stylelint, and links |

The full list is in [`docs/architecture.md`](docs/architecture.md#repository-layout).

### How changes land

The branch prefix sets the lane. Content goes on `gen/` and `revise/`
(routines) or `manual/` (by hand), and the owner reviews and merges those PRs.
Everything else goes on `dev/`, opens a PR titled `<area>: <summary>`, and
merges when CI is green. Merging to `main` updates `/next/`, and a release tag
publishes to production.

More: [`docs/workflow.md`](docs/workflow.md), [`AGENTS.md`](AGENTS.md).

## Read next

- [`AGENTS.md`](AGENTS.md): how to work in the repo.
- [`docs/README.md`](docs/README.md): the docs index.
- [`docs/architecture.md`](docs/architecture.md): the overview and the glossary.
- [`CHANGELOG.md`](CHANGELOG.md): what changed in each release.
- [`ATTRIBUTION.md`](ATTRIBUTION.md) and [`docs/licensing.md`](docs/licensing.md): licensing.
