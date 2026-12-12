# TTRPG Content Library

A free, browsable library of D&D 5e content built on the SRD 5.2: its rules,
classes and subclasses, species, backgrounds, feats, spells, creatures, and
magic items, with original entries alongside. It's made for DMs who look
things up and prep sessions, on a phone at the table or a laptop at a desk.

New here? Start with the [quick reference guide](GUIDE.md).

**Browse it:** https://bardic-inspiration.github.io/ttrpg-library/

## What you can do

- **Look things up.** Browse one type at a time, filter, and search entries.
- **Take entries with you.** Collect entries as you browse, then print them or
  download them as JSON or PNG from the Collection drawer. Creatures, spells,
  magic items, and custom conditions and equipment also download for Open5e.
  Classes, subclasses, and species print and download as JSON, but have no PNG.
- **Know what's what.** SRD 5.2 entries are reproduced as published, and
  original entries are kept separate.

The site is static: no accounts, no servers.

## Where it's going

What each release added is in [`CHANGELOG.md`](CHANGELOG.md). The highlights so
far:

- **The full SRD 5.2 rules base**, as linked data that your own content can
  build on.
- **A redesigned interface** for fast lookup and one-button export.
- **Import and export with Open5e.**

Built on `main` for the next release, v1.3.0: a sourcebook redesign of the
site, with a contents sidebar, landing and source pages, filterable type
tables with an inline preview pane, a Collection drawer, and a search field.

Three development tracks carry on ([`spec/tracks/`](spec/tracks/README.md)):

- **Integrations:** import and export for more open TTRPG formats, for VTTs
  and other sites.
- **Images:** public domain and openly licensed art on entries.
- **Rulesets:** a second published ruleset.

## Contributing

Request new content or a revision by opening an issue. Every change is a pull
request that a person reviews and merges. To work on the code, install Node 22
LTS, run `npm ci` and `npm run dev`, and read [`AGENTS.md`](AGENTS.md) first.

## Attribution

The TTRPG Library is a growing collection of tabletop roleplaying content
built on the System Reference Document 5.2 for the 2024 edition of the
fifth-edition rules, with original entries alongside. Every entry is stored as
data, so its stat block is computed from the same rules everywhere it appears.

> This work includes material from the System Reference Document 5.2 ("SRD
> 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd.
> The SRD 5.2 is licensed under the Creative Commons Attribution 4.0
> International License, available at
> https://creativecommons.org/licenses/by/4.0/legalcode. This site adapts
> that material: it is reformatted for the web and its wording is composed
> from structured data.

The library uses only SRD material. It is not affiliated with or endorsed by
Wizards of the Coast.

- **Content** (the entries and the generation guidelines):
  [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Code:** MIT.
- **Fonts:** Alegreya, Alegreya SC, and Alegreya Sans, under the SIL Open
  Font License 1.1.
- **Icons:** Lucide, under the ISC License.

Full credits are in [`ATTRIBUTION.md`](ATTRIBUTION.md), and how licensing is
handled is in [`docs/licensing.md`](docs/licensing.md).
