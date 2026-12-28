# Variant Rule guideline (dnd-5e-2024)

How to write a `variant-rule` entry. The schema is `schemas/variant-rule.schema.json`. This file covers what the schema and the checks can't: what a variant rule is for, names, and prose.

## Tone and voice

- A variant rule is a standalone optional, replacement, or expansion rule module that a DM can adopt at the table. `summary` is one plain sentence saying what the rule changes or adds and when to use it.
- `description` holds lore, framing, or design intent; `stats.sections` hold the actual rules and procedures.

## Naming

- Clear, descriptive title case that names the procedure or subsystem: "3D6 Hex Crawl", "Gritty Realism Resting".
- Original: no SRD entry's exact name of any type, and no proper noun that isn't in SRD 5.2 (`config/blocklist.json` is a floor, not the whole rule).

## Balance targets

- Set `mode` honestly: `expands` adds new subsystems without changing core rules, `modifies` adjusts existing rules, and `replaces` substitutes for core rules (and requires `affects`).
- Set `complexity` (`light`, `moderate`, `crunchy`) to reflect tabletop bookkeeping overhead.

## Prose style

- Organize rules into ordered `sections`, each with a concise `title`, a unique `id` slug, and optional `kind` (`rule`, `procedure`, `options`, `dm-guide`, `example`).
- Use pipe tables with die headers (`d6`, `d20`) or roll cells (`1d6`, `3d6`) for random tables and outcomes; use `:::timeline`, `:::callout`, and `:::preview-list` directives where structured steps or asides help.

## Dependencies and SRD references

- Declare dependencies on other variant rules via envelope `requires` (referencing `variant-rule/<id>`), never via circular chains.
- Keep companion content (creatures, items, spells, encounters, etc.) as standalone entries that declare envelope `requires` on the variant rule (and link them from `section.entries` where helpful) rather than embedding definitions inside the rule.
- Reference core SRD rules and primitives via `{ref:...}` tokens or `stats.affects` rather than restating core rules text.
