# Campaign page: prototype handoff

A clickable prototype of the redesigned campaign page, filled with the
library's Chains of Kharaxis. It is a reference for porting into the site on
`dev/` branches, not code to merge: this is a `spike/` branch and fails CI by
design. The port's plan is spec #899 (sub-issues #896, #897, #898).

- Live prototype (Claude artifact): https://claude.ai/artifact/HsgJRPgbV84CMtc23WbrAd
- Open [`index.html`](index.html) in a browser. It is one self-contained file.

| File | What it is |
|---|---|
| `index.html` | The page, with the campaign's data inlined |
| `template.html` | The same page with a `/*DATA*/` placeholder, the one to edit |
| `build_data.py` | Reads the campaign, its modules and maps (with their diagram SVGs) from the library and writes `data.json`; inline it into `template.html` to rebuild `index.html` |
| `smoke/tabs.mjs` | jsdom run over every tab: tab rows and hashes, chapter timelines, the maps and lore lists, the hex crawl tool |

Run the smoke test with jsdom installed anywhere on the path:
`npm i --no-save jsdom && node prototypes/campaign-page/smoke/tabs.mjs`.
Rebuild: `python3 build_data.py <repo root> data.json`, then replace
`/*DATA*/` in `template.html` with the file's contents (escape `</` as `<\/`).

## The design in one paragraph

The page is a set of tabs: Overview, Chapters, Characters, Lore, Maps and
Variants, on one row with no scroll bar, and a second row for the numbered
parts of a tab when it has them (Chapter 1, 2...; one tab per variant rule).
The tab bar sticks to the top and each tab has its own hash. Overview gives
Levels, Players, Length and Complexity, the premise, the objectives on a
Timeline and the world map. Chapters is a vertical Timeline with numeral
medals; each chapter lists its modules on a compact Timeline, then threads,
characters, maps and a link into the hex crawl, in one column. Characters
are grouped by role with chapter marks. Lore and Maps use the RulesList
layout: a list beside a preview of the full entry or the map's diagram. The
3D6 Hex Crawl tab treats Risk and Chaos as scores (a danger meter; good, no
or bad luck) and gives Terrain as a spatial relationship, with each map's
line as scenery. There is no help text.

## Decisions from review

- Tabs by chapter, not one long page: tabs are modular, and variant rules
  extend the page as tabs of their own.
- Arcs are renamed Chapters.
- Facts: Levels, Players, Length (Short, Medium, Long, Epic), Complexity
  (Beginner, Intermediate, Advanced); no counts, nothing from the travel
  variant. Players, Length and Complexity are sample values here.
- Risk and Chaos are scores with no prose; only Terrain has prose, and it
  sets spatial relationships, not the type of land.
