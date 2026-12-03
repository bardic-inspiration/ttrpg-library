# Design decisions

A record of what each version decided and why. The v1.0.0 section is distilled
from `SPEC.md` at the `v1.0.0` tag, the milestone issues and their comments,
the decision comments those issues link to, and the dev PR descriptions. From
v1.1.0 on, the PR that makes a decision adds its row (`AGENTS.md` "Rules").

**This is history, not a set of rules.** The decision rows describe what a
version did. Later versions may change any of them (the themes, the look, the
gallery, the type formats) without arguing against this file. The principles
are what carries forward: they are the reasons v1.0.0 chose as it did, and they
remain the guide for weighing new designs. What the library does now is in the
current docs and code.

Each row states what was decided. The reason is kept high level: usually one of
the principles below, otherwise a short note. **Source** names the PRs and
issues where the decision was made or last changed; read them for the full
argument. Exact rules lived in the schemas, `tables.json`, `derive.ts`, the
guidelines, and the skills. Only the final state of a decision is recorded; a
reversal is noted only when it explains the reason.

## Principles

| | Principle | Meaning |
|---|---|---|
| P1 | Files are the database | One JSON file per entry, in the repo, reviewed as an ordinary diff. Static build and GitHub Actions; no runtime services. |
| P2 | Fail closed | Rules data is strict. An unknown or malformed value fails CI instead of being skipped, because a silent skip loses an entry with no signal. It applies to every field. |
| P3 | One source per fact | Each value, rule, or decision is held in one place. Derived values are computed, never stored. Shared logic is one helper used by every consumer. Copies drift. |
| P4 | Configuration over code | A new type, page size, exporter, theme, or filter is a data or file addition, not a code change. |
| P5 | SRD fidelity, custom originality | SRD entries keep SRD 5.2's rules and meaning; the site's house style may adapt their form (#273). Custom entries borrow no SRD entry name and no non-SRD intellectual property. |
| P6 | Templates own presentation | Entries hold content; templates hold wording, order, and typography. One streamlined rule beats per-entry formatting. The data models the gameplay meaning, not every printed variation. |
| P7 | Humans request, review, merge | Routines do the writing. Review needs no arithmetic. Merging to `main` is the only step that publishes. |
| P8 | Enforced, not by convention | Lanes, text rules, and accessibility are checked by CI. Every content change made by code is visible. |
| P9 | Shareable later | A private tool now, but licensing, attribution, stable URLs, and an original look are right from day one. |
| P10 | Cheap, safe refinement | The UI is tuned through tokens and a style guide, with WCAG 2.2 AA checked automatically. |
| P11 | Weight follows the selection | Pages load a lean index; full data is fetched only for what the reader picks. |
| P12 | A durable record | Sessions have no memory, so decisions live in the repo, issues, and PRs, and every merge leaves `main` consistent. |

## v1.0.0

The library as built at the `v1.0.0` tag.

### Scope

| Decision | Why | Source |
|---|---|---|
| A library of D&D 5e content on SRD 5.2, ruleset `dnd-5e-2024`, with types `creature`, `magic-item`, and `spell`. | P9: the SRD is CC-BY-4.0 | #1 |
| The library holds SRD entries and custom entries. | The full SRD proofs the schemas and UI against everything they must hold | #77, #128 |
| Every SRD entry whose type takes tags carries `tags.source: "SRD"`, beside `meta.source.srd`; components, which have no tags, carry none. | The `source` tag is a conventional key that gives the gallery an SRD filter with no configuration; adding tags to components would change their schema. | this PR |
| Public repo and Pages site on the free plan, not promoted. | P9 | #1 |
| No backend, database, accounts, user submissions, or in-browser editing. Every change is a PR. | P1, P7 | #1 |
| v1.0.0 is a prototype; v1.1.0 a complete product for one user; v1.2.0 and later explore multiple users and a public site. | | #95 |

### Entry model

| Decision | Why | Source |
|---|---|---|
| One file per entry at `content/<ruleset>/<type>/<id>.json`; the path must match the entry. | P1 | #1 |
| A fixed envelope: `ruleset`, `type`, `id`, `name`, `summary`, `stats`, `meta`, and optional `description`, `tags`, `image`. Unknown top-level keys fail. | P2 | #1, #21 |
| Three zones: `stats` strictly validated, `tags` open and flat, `meta` for provenance. | P2: lists of actions flatten into meaningless filter paths, and open rules data lets typos pass | #1 |
| An unknown ruleset or type fails CI (the field is `ruleset`, not `version`). | P2 | #1 |
| The ID is the slug of the name at creation and never changes; a rename keeps it. A collision gets a new name, never a numeric suffix. | P9: stable URLs; sequential IDs collide across parallel branches | #1 |
| IDs and names are unique within a type, not across the library. Everything that identifies an entry carries its type (`<type>/<id>`). | Different types are different things: the Giant Insect spell and a Giant Insect creature | #146 |
| Near-duplicate names within a type warn, except between two SRD entries. | Catches "Frost Lance" vs "Frost Lances"; SRD names can't change | #119, #146 |
| Tags are a flat map, and every key is filterable with no configuration. Filtering ignores case; display keeps it. | P4 | #1 |
| `meta` records dates, the source kind (`routine`, `revise`, `manual`), fulfilled issues, the gap bucket, and the SRD flag. It is shown and sortable, but isn't a tag. | P7: traceability | #1, #77 |
| Text fields take a markdown subset: paragraphs, bold, italic, lists, line breaks, pipe tables. No headings, links, HTML, or images. | P8 | #1, #39 |
| The markdown check lexes with the same parser the site renders with, and finds its fields through a schema keyword (`markdownSubset`). | P3: a new `Text` field gets the check with no code change | #39 |
| Pipe tables sit inline in any text field, SRD or custom. A bold-only paragraph directly above a table is its title, rendered as a caption, in plain text only. Malformed tables fail. | SRD text keeps its order; P6 | #145, #182 |
| Links carry no display text. A ref object (`{ ref, note? }`) sits at `RefOrText` fields, and a `{ref:<type>/<id>}` token works in any text field. Both render the target's current name. | P3: a rename updates every link | #35, #146, #147 |
| A plain string names SRD content not in the library; once the entry is in, it's a ref. | | #35, #77 |
| Every ref must resolve, within the same ruleset. Deleting a referenced entry fails. Back-references are computed, and the ruleset names each relation ("Casts" / "Cast by"). | P2, P3 | #35 |
| Required fields always display. Optional fields display only when present, and omission is the only way to say "doesn't apply": schemas reject `0`, `false`, and empty stand-ins. Templates decide from presence alone, through one helper. | P3: presence and applicability can't disagree | #40, #41 |
| A DC displays only when there is one: an authored DC is omitted, and a derived DC is switched off by a flag. | One rule for every type | #183 |
| Art is an optional repo-relative `image`. With no art there is no container or placeholder. | | #1, #100 |

### Rulesets and derived values

| Decision | Why | Source |
|---|---|---|
| Everything ruleset-specific is one folder meeting one module contract: schemas, tables, derivations, tokens, checks, ref labels, guidelines, SRD manifest. | P4: adding a ruleset is adding a folder | #1, #21 |
| Entries store only authored inputs. The ruleset computes XP, PB, HP, modifiers, saves, skills, passive Perception, attack bonuses, DCs, and damage averages at build time. | P3: no mismatches, no arithmetic in generation, one place per rule | #1 |
| A deliberate deviation is an explicit non-zero `adjust` or damage `bonus`, and each one is listed as a warning. | P7: the reviewer confirms it | #1 |
| Numbers the rules leave to the author (AC, spell dice, an item's DC) stay stored. | | #1 |
| Creature prose shows derived numbers only through tokens. A literal number that looks derived fails; `{dc=<n>}` marks an authored DC. Spell and item text is exempt, since its numbers are authored. | P3 | #21, #99 |
| Display forms such as the U+2212 minus are display only; data and exports keep plain numbers and ASCII formulas. | Exports carry the data | #94 |

### SRD and custom entries

| Decision | Why | Source |
|---|---|---|
| An SRD entry reproduces the SRD unmodified: exact name, every rendered number, text word for word, with derived numbers as tokens. | P5 | #77 |
| SRD text is transcribed from the reference PDF in the repo, never from memory. | | #106, #135 |
| An SRD entry fills every structured field and keeps every sentence, even where they repeat each other. The no-restating rule is for custom entries only. | An SRD entry needs both the data and the verbatim rule | #125 |
| Where derivation can't reach an SRD number, `adjust` matches it ("matches SRD"). A number that contradicts the entry's own stats is a misprint: the derived value stays, and the misprint is recorded. | P5, P3 | #77, #183, #171 |
| Ruleset warnings are skipped on SRD entries; errors still apply. | SRD content is literal | #99 |
| Templates own an SRD entry's typography. A printed detail the fields can't hold goes in the nearest free-text field, and a new field is added only for a detail that recurs with a fixed shape. Template-owned differences from the PDF are listed, not worked around. | P6 | #147, #183, #171 |
| An SRD entry gets an authored one-line `summary` and no `description`. | The SRD has neither | #77 |
| SRD entries are flagged in `meta`, added only by an SRD request or an import stage, never by gap fill. A revision only brings one closer to the SRD; a variant is a new custom entry. | P5 | #77, #137 |
| A custom entry uses no SRD entry's exact name, no SRD proper noun, and no duplicate SRD concept. It may build on common SRD words ("Fire Zombie"). | P5 | #77, #146 |
| A blocklist of non-SRD proper nouns applies to every text field, matching case, diacritic, plural, possessive, and joined-word variants. A false positive is fixed by editing the list in a PR. | P5, P9; the decision stays visible in history | #39 |
| A checked-in SRD manifest, tiered `complex` or `simple`, and a coverage script define when the import is complete. | A measurable finish line | #128, #137 |
| SRD import stages bypass routines: sub-issues worked in owner-started sessions with the `srd-import` skill wrapping `generate` and `revise`. A format-fix PR may add the SRD entries that motivated it. | The fix is shown working on real entries | #129, #137, #145, #177 |

### Type formats

All three types render in SRD 5.2 form (P6). The fields below were added during
the SRD import to hold printed forms, following the nearest-field rule.

| Decision | Why | Source |
|---|---|---|
| Creature attack and save lines are generated from structured fields, never written as prose. | P3, P6 | #1, #21 |
| Creature display follows fixed rules whatever the JSON order: speed and sense order, a semicolon before Passive Perception, title case with minor words lowercase, damage-sentence continuation, one line per spell list, the legendary uses line first, Spellcasting after other actions. | P6 | #94, #147, #183 |
| Creature languages are `spoken` and `understood` lists of free-text items, plus telepathy and a note. | Model speaking versus understanding, not every combination | #96 |
| Creature forms: conditional damage riders, attack notes, flat and untyped damage, swarms, speed, sense, and condition qualifiers, skill `adjust`, `shortName`, `noComponents`, `noSaveDc`, `onFailureOrSuccess`, optional `actions`, and the SRD's recharge values and wording. | SRD import | #99, #147, #152, #168, #183 |
| Magic-item forms: charges as an integer or dice with optional recharge, variable charge costs, and per-variant rarities that keep `rarity: varies` for the gallery. | SRD import | #124, #165, #186 |
| Spell forms: `castingTime.trigger` as `Text` on reactions and bonus actions, a casting-time note, ranges in miles, until-dispelled-or-triggered and "Up to" durations. Material text is exactly as printed; cost and consumption are data only. | SRD import; P6 | #123, #160 |
| The spell level line reads as SRD 5.2 does ("Level 3 Abjuration", "Evocation Cantrip"), on cards and in the gallery alike. | P5; replaces an earlier "1st-level" choice | #122, #147 |
| A stat block printed only inside a spell or item is embedded (`statBlocks`): authored as printed, with only modifiers and saves derived, and not an entry. One that is its own SRD creature is linked instead. | Its numbers scale with the spell or caster | #146 |
| Every inline heading prints bold italic, both template labels and headings written in text. | SRD 5.2 typography | #152 |

### Validation

| Decision | Why | Source |
|---|---|---|
| Schemas are plain JSON Schema (draft 2020-12), validated with Ajv. | P1 | #1 |
| Errors fail CI; warnings appear in local output and the job summary but don't block. | | #1 |
| Checks that apply to every type: path, uniqueness, refs, markdown subset, blocklist, placeholder text, image path and size. Type checks cover cross-field rules a schema can't express. | P8 | #30, #39, #191 |
| Balance isn't enforced by CI. It is judged in review against guideline targets, and the PR summary shows the derived numbers. | P7 | #1 |

### Registry and gallery

| Decision | Why | Source |
|---|---|---|
| `config/types.json` holds display and generation defaults only. Validation reads it only to confirm a type is registered, and it doesn't decide display. | P3, P4 | #1, #40 |
| Only curated `stats` and derived paths become facets; every tag is filterable. | Nested rules data makes poor filters; tags are made for it | #1 |
| Ordered enums declare their order. Value formats (`cr`, `spell-level`, `rarity`, `title`) are opt-in, so tags and free text display as stored. | | #43, #121 |
| The index builder writes a lean, deterministic `library.json` plus a raw copy and an export bundle per entry, and never computes a rules value itself. | P3, P11 | #43, #58 |
| The gallery is one client-side island over `library.json`, filtered in memory, with a no-JavaScript list fallback. It's sized for a few thousand entries. | P1, P11 | #47 |
| Values in a filter combine with OR, filters with AND; an entry missing a value never matches. | | #47 |
| Query, sort, and filters live in the URL in one canonical form. Selection stays in the page. | Any view can be bookmarked or shared | #47 |
| Cross-type galleries sort by name, type galleries by the registry default, and ties always break to a unique order. | Order never depends on file order | #101 |
| Every data fetch revalidates with the server, through one helper. | A deploy shows on the next load | #89 |
| Navigation is built from the registry. The SRD statement is in every page footer. | P4, P9 | #48 |

### Templates and styling

| Decision | Why | Source |
|---|---|---|
| One template per type plus a generic fallback. The same component renders on screen, in PNG capture, and in print, through a `mode` prop. | P3 | #1, #48 |
| Templates are built from small parts with one job each, over semantic markup. | P10 | #48 |
| Templates never compute rules values. Tokens render first, then markdown, through one sanitizing helper; fields that aren't `Text` are escaped. | P3 | #48, #90 |
| Plain CSS: custom properties, cascade layers, nesting, container queries. No framework, preprocessor, or CSS-in-JS. | P1 | #1, #45 |
| Design values live only in layered token files; a literal value anywhere else fails Stylelint. | P10 | #45 |
| Type and rarity accents come from data attributes, not per-type CSS. | P4 | #45, #47 |
| System, Light, and Dark themes. Print and PNG capture always use light. | | #45 |
| The look is a clean reference book, original, with no official art or ornaments. Alegreya fonts and Lucide icons, self-hosted. | P9; self-hosted fonts keep PNG captures faithful | #1, #45 |
| A style guide page, stress-case fixtures, and on-demand snapshots support refinement. Snapshots are not a CI gate. | P10: a deliberate design change never fights a failing snapshot | #45, #49 |
| WCAG 2.2 AA: token contrast tests, axe on built pages in both themes, color never the only signal, motion off under reduced motion. | P8, P10 | #45, #48 |
| Tables have one site-wide style and scroll inside their own box; the page never scrolls sideways. | WCAG reflow | #145 |

### Export

| Decision | Why | Source |
|---|---|---|
| Exporters are modules listed in `config/export.json`, each offering entry scope, set scope, or both. | P4: a format translator is one more module | #1, #54 |
| Every exporter receives `{ entry, derived }`. Gallery set actions fetch per-entry export bundles to build them. | One interface for both scopes; translators need full items | #52, #58 |
| JSON is the native format: the raw entry, inputs only. | P1 | #1, #54 |
| PNG is a DOM capture of the template, from an inert capture source, in light theme, with a short attribution footer. | Discord and VTTs | #1, #55 |
| PDF is the browser's print of print CSS, not an image. The print view fetches per-entry print fragments. | Vector text and multi-page stat blocks; P11 | #1, #51, #56 |
| Every printed page carries the short attribution and the entry name; the full statement prints after the last entry. Print has no art. | The full statement doesn't fit a 4×6 margin | #56 |
| A failed export does nothing and says so in a status region. | | #54, #58 |

### Generation and revision

| Decision | Why | Source |
|---|---|---|
| GitHub Issues are the request queue, through content-request and revise-request forms. `config/defaults.json` fills what a request leaves out. | P7 | #1, #66, #67 |
| Routines follow a run order read from `docs/routines.md` on `main`: revisions, then revise requests, then content requests, then gap fill. | Review feedback is never starved; a run-order change is a reviewed PR | #70, #76 |
| `in-progress` claims an issue and `needs-info` parks a question; a claim is stale after 24 hours. | | #1, #76 |
| No batch size limit; a request's count is taken on trust. | Owner's call; replaces an earlier cap | #161 |
| The `generate` and `revise` skills are generic across types and rulesets. Tests check every path and script they name. | P3, P4 | #69, #74 |
| Revision is driven by PR comments (free text, `drop`, `regenerate`). Replies carry a handled marker, and the run-order sweep guarantees each comment is handled. | Most feedback is "adjust this"; routines post under the owner's identity | #1, #74 |
| Each type has a guideline with fixed sections, written for custom entries. Its balance targets are met by choosing inputs. | P3 | #68 |
| Gap buckets are a list of axes (numeric bins or listed values), labeled as gallery queries. A script picks the bucket, with fixed tie-breaks. | Scheduled runs need direction without a human | #57, #75 |
| Guidelines, skills, defaults, and routine prompts are development, not content. | They change every future run | #1 |

### Repository, lanes, and CI

| Decision | Why | Source |
|---|---|---|
| One repo, two lanes, kept apart by branch prefix, labels, templates, and a CI lane check. | A schema change and its migration land together; P8 | #1, #18 |
| Content lane: `gen/`, `revise/`, `manual/`, touching only content and art. Dev lane: every other branch, unprefixed included. `spike/` branches fail. | A web-editor edit needs no rename; spikes can't merge | #18, #26 |
| A dev PR that changes content gets the `migration` label automatically, and the lane check waits for it. | P8 | #161, #185 |
| `validate` is the single required status check, aggregating the lane's jobs. | Branch protection never depends on which jobs a lane runs | #18 |
| Content PRs run validate and build; dev PRs add types, tests, and a11y; docs-only PRs run only the lane rules. | Fast feedback where code can't change | #18, #136 |
| No required approval: merging is the approval. | Routines open PRs under the owner's identity, and GitHub blocks self-approval | #1 |
| Squash merge with the PR title as the message, so `main` reads as one line per change in two visible streams. | | #1 |
| The labeler runs on `pull_request_target` and never runs PR code. | Security | #18 |
| CI uses the latest Node 22 patch; cloud sessions install with `npm ci`. | Reproducible installs | #17, #44 |
| Code is MIT; content is CC-BY-4.0. The SRD statement appears in `ATTRIBUTION.md`, the footer, `/about/`, and print. | P9 | #1, #45, #56 |

### Working process

| Decision | Why | Source |
|---|---|---|
| Don't invent behavior: a gap in the spec is settled with the owner, and written down, before code depends on it. | P12 | #2 |
| One issue per PR. A multi-item issue is one PR with one commit per item; small related issues are bundled. | The owner merges once | #91, #126 |
| Milestones are tracking issues whose ordered sub-issues form one dev queue. A new issue is placed before the first issue that depends on it. GitHub milestones aren't used. | Sessions can't manage GitHub milestones, which have no order | #2, #32, #95 |
| Checks that need a human or a live service aren't milestone criteria; they go in the Testing backlog. | A pending manual check never blocks work | #38 |
| No triage routine: the session that files an issue places it. | | #95 |
| `SPEC.md` becomes reference docs for what's built plus a stage spec for what isn't; citations use file and heading; docs defer to code for exact rules. In progress under #108. | P3, P12: a routine must not act on unbuilt design | #95, #108 |
| v1.1.0 starts with a design-only phase, one owner-led session per area. | Unknowns are worked out before they meet the dev rules | #95, #110 |

## v1.1.0

### Working process

| Decision | Why | Source |
|---|---|---|
| Docs-as-code with a light subset of common practice: reference and explanation docs only, one decision record per version instead of numbered ADRs, the stage spec as the design-doc step, and field meanings in schema `description`s. No arc42, C4, docs site generator, or wiki. | Complete and agent-readable without overkill; P3 | #196 |
| `docs/README.md` indexes the docs. Topic files are flat, one per subsystem, with the same four sections, and are cited by heading. | An agent finds one focused file and reads it; P3 | #196 |
| The stage spec is a folder, `spec/v2/`, with one file per design area, kept outside `docs/` so routines never read it. | Built parts are easy to delete, and the stage ends when the folder is empty | #197 |
| No status table: design, build, and built status come from the design issues, the build milestone issues, and the file tree. Front matter holds only an area's issue and dependencies. | P3: a table would copy state GitHub already holds | #197 |
| Every area file follows one template (Goal, Current, Design, Cases, Migration, Done when, Open questions, Out of scope), with only Goal and Design required. A test checks the front matter, the sections, and that the entries cited under Cases are real. | Seven sessions write seven files of the same shape; designs are checked against the real library; P8 | #197 |
| A gap found while building is decided by the session and recorded in the PR if a different choice wouldn't change behavior other work depends on. Otherwise it stops and goes to the owner, as an open question for v1.1.0 design. | v1.0.0 handled gaps inconsistently, sometimes stopping and sometimes guessing | #197 |
| A PR that makes a decision lists it under "Decisions" and adds its row here. | v1.0.0's decisions were spread across comments, interviews, PRs, and spec edits; P12 | #197 |
| Each build milestone starts with a pilot on its hardest cases, and an approved design can be amended by a small spec PR at any time. | v1.0.0's pilot, fix, bulk sequence turned discoveries into planned work | #197 |
| `SPEC.md` is retired into the topic docs, schema descriptions, `AGENTS.md`, and `spec/v2/`. Its v1.0.0-only parts (non-goals, changes from the preliminary design, the delivery plan, the example entries as prose) aren't carried over; the `v1.0.0` tag keeps them, and the example entries live on as test fixtures. | P3: one home per fact; the stage spec holds only unbuilt design | #95, #108 |
| A link check runs in the `lane` job, so docs-only PRs get it, and in `npm run check`. It fails on a cited file or heading that doesn't exist, a broken relative Markdown link, and any section-number citation. | A renamed heading is most likely in a docs-only PR; P8 | #108 |
| Markdown files cite docs with relative links titled by the heading; code cites `docs/<file>.md#<heading>` as plain text. | Readable in both places, and both forms are checked | #108 |
| v1.0.0's allowance for a format-fix PR to add the SRD entries that motivated it isn't carried over: it was scoped to the SRD import, which is done. The entries a fix unblocks come in the next batch. | | #108, #319 |
| Gap fill is off until v1.1.0 is built. | Entries made in the v1.0.0 shape would only add to v1.1.0's schema migrations | #95, #109 |
| Text-only PRs (docs plus Markdown only tests read: the stage spec, skills, and guidelines) skip validate, build, and the type and style checks, and run the tests. `dev-checks` runs alongside `content-checks`. | Fast feedback where the build can't change | #212 |
| A session takes one issue, or one batch of an import stage, and a new session takes the next. | Every turn re-reads the session's context, so a long session costs more per turn; the docs and PRs carry what the next one needs | #234 |
| Agents watch only PRs that may need their work: dev PRs, until merged or until the owner turns on auto-merge. An owner-started session's content PRs aren't watched. | Each event is a turn; most events on a PR the owner merges need nothing | #234 |
| An import batch that refs a type still in an open PR waits for it to merge, rather than stacking on its branch. | Stacked branches cost merges of `main`, re-validation, and PR-number mix-ups | #234 |
| A test that validates library entries loads the whole library except the types its fixtures stand in for. | A link added in content broke tests that loaded a few types by hand, twice in one stage (#284) | #234 |
| The SRD import's PDF extraction is a committed Python module, `scripts/srd-extract/`, which stage converters import; the converters stay in scratch. CI only compiles it. | Four stages rebuilt the same extraction and rediscovered its edge cases; pdfplumber has no TypeScript equivalent, and CI never reads the PDF | #234 |
| v1.1.0 concludes in its current state: Milestone 8 ends at the translator framework, Open5e, and the import flow, and Milestone 9 becomes a final code and docs review (#317) before close-out (#255). The rest of `translators.md` and all of `art.md` move to ongoing development tracks, Integrations (#315) and Images (#316). | v1.1.0 is usable without them, and neither needs a version boundary to continue | #220, #221 |
| A development track is a tracking issue with no end, and its unbuilt design is one file in `spec/tracks/`, in the area-file shape and checked by the same test and link check. Tracks join the dev queue after the last milestone, Integrations then Images. | The stage spec is removed at close-out, so deferred design needs a home that outlives v1.1.0; the order keeps v1.1.0 first and the old milestone order | #315, #316 |
| Milestone 8's WCAG 2.2 AA review is folded into Milestone 9's, since #220 closed without a milestone PR. | One review covers what the last two milestones added | #220, #221 |
| Validation issues name each file by its path from the repo root, taken as the content root's parent as the image check already takes it: `content/…` for an entry, `rulesets/…` for rules data. An entry's own `file` stays under the content root, where the build copies it from. | Entry and rules issues used different roots, so `validate` printed `content/rulesets/…` and `build:index` dropped `content/`; one root lets both print the path as carried | #319 |
| Every npm script is pre-approved in `.claude/settings.json`, `dev` included, and a test checks the rules against `package.json`. A script that takes arguments gets a `:*` prefix rule. | An unattended routine must never stop at a permission prompt, and CLAUDE.md says every script is pre-approved; P8 | #319 |
| The force-push block adds wildcard rules for `--force` and `-f` after other arguments and for a `+<refspec>`, and CLAUDE.md says which spellings it doesn't catch. | Permission rules are patterns, so no list names every spelling; the block is a backstop for the no-rewrite rule, and saying how far it goes keeps sessions from leaning on it | #319 |
| `ATTRIBUTION.md` isn't docs-only, since `npm run import` rewrites it and a test checks the result; it is text-only, like `docs/routines.md`, and stays a content-lane extra. | A file a script and a test read can break the next import, so a change to it runs the tests; no build, type, or style check reads it | #319 |
| The PR job summary is built as `workflow.md` documents it, from the validator's result for the PR: the summary field read as its facet reads it, a dnd-5e-2024 creature's AC, derived HP, and each action's attack bonus, DC, and damage with its average, every warning the library has, and the new back-links. | The owner's choice over trimming the doc, for less overhead and staleness risk; every warning, since a near-duplicate name warns on the older entry's file | #319 |
| A new back-link is a link from a changed entry or component to a target its merge-base version didn't link to, read from the base file's refs without validating it, labeled as the target's page labels it, and leaving out the links among a page's own parts. | The base isn't validated with the PR's code, which a migration would fail; a page shows its own parts itself | #319 |
| With the SRD import done, a format-fix issue and an SRD upkeep issue (a link pass, a correction, a review) go in the dev queue under the current milestone or a track issue, placed like any dev issue. An upkeep issue has no `request` label, so routines never take it. | The import's milestone is closed, and the Dev Queue already places every issue | #319 |
| The `srd-import` skill is archived to `.claude/archive/srd-import/`, kept for the record outside `.claude/skills/` so it no longer loads, and its test is retired. SRD entry upkeep goes through the `generate` and `revise` skills. | The SRD import is done | #319 |
| At close-out, `spec/v2/` is removed. Its file template, section meanings, and checks move to `spec/tracks/README.md`; `tests/stage-spec.test.ts` keeps its name and checks only `spec/tracks/`; the link check no longer recognizes `spec/v2/` citations. | The stage is finished when only its README is left, and the tracks must not depend on a removed folder | #255 |
| Gap fill is on again. | It was off only so no entry was made in the v1.0.0 shape before v1.1.0's schemas were built, and they are | #109, #255 |
| Versions are named by their tags: v1 is v1.0.0, v2 is v1.1.0, and v3 is v1.2.0. A path that held a version, `spec/v2/`, keeps its name, since that is the folder as it was, and issue and PR titles keep theirs. | Releases are tagged, and the docs should name versions as the tags do | this PR |
| Version numbers take SemVer's form: a minor release is a planned version, a patch releases spot fixes, and a major is kept for a change the owner names. | SemVer's API rules don't fit a one-user site with no outside API; its form and ordering still do | this PR |
| `CHANGELOG.md` follows Keep a Changelog and is written in a `release: v<version>` PR from the PRs merged since the last tag, not by each dev PR. The owner tags the merge and publishes a GitHub release with the section as notes. | Parallel sessions would conflict on an Unreleased section, and squash commits already list every change | this PR |
| Code never names a version, and docs describe the present; when and why things changed lives in the changelog and this file. | A version named in code or a present-tense doc goes stale at the next release | this PR |
| Docs, specs, and tests cover only what is in the repo. Routine schedules, setup, and whether a routine or gap fill is on are the owner's practice outside it, so `routines.md` loses its Schedule and Setup sections, `generation.md`'s Schedule becomes Routine prompts, and the tests that pinned the schedule and gap fill's state are removed or no longer read it. | They are owner notes that reached the docs through sessions, and go stale without a PR | this PR |
| A content session runs a self-review list before opening or pushing to a content PR, `npm test` included, and ticks it in the PR body. A test that fails on a rule-following entry becomes a dev issue the PR waits for. Content CI stays validate and build. | Content PRs broke library-wide tests twice (#351, #360) and the owner's review caught what a checklist would | this PR |
| Open5e export reports equipment outside a weapon, armor, or Adventuring Gear (a tool, a mount, a vehicle) as a whole entry that doesn't import back, since import can't read its group from Open5e's category. Import is unchanged. | The round trip reports every difference, and the first custom tool (#360) came back as nothing | this PR |

### Linking

| Decision | Why | Source |
|---|---|---|
| v1.0.0's ref standard carries into v1.1.0 unchanged: ref objects at `RefOrText` fields and `{ref:…}` tokens in text, keyed by `<type>/<id>`, with relations typed by field, labels in the ruleset's `refs.ts`, and back-references computed. Existing entries need no migration. | It works in practice and already covers what new types need; P3 | #111 |
| A new type links through `RefOrText` fields it declares, with a label pair in `refs.ts` for a relation that needs its own wording, rather than a new link mechanism. Each type's fields and labels are set in the type extension design. | P4: a new link is a schema and label addition | #111, #112 |
| Linking is part of authoring: an entry links every library entry it mentions or uses, and a link pass links mentions written before their target existed. | Already the `generate` and `srd-import` rules; the owner confirmed them as the standard | #111 |
| An area with no build of its own (`linking.md`) is deleted part by part, each by the first build PR that exercises it. | Keeps the stage spec's "emptied by building it" rule | #111, #214 |
| Ruleset primitives (SRD conditions, equipment items and groups, glossary terms) and hidden components are link targets with `<type>/<id>` keys, rendered as links to their anchors. An extension shares its type's keys. | One link form whatever the target; P3 | #111, #112 |

### Types

| Decision | Why | Source |
|---|---|---|
| v1.1.0 covers every SRD 5.2 component: glossary terms, conditions, equipment, feats, backgrounds, species, classes, and subclasses, alongside spells, items, and creatures. | Ruleset completeness: user content builds on the full SRD | #112 |
| The ruleset splits into rules (glossary terms, conditions, equipment) and content (everything else). | Separates the ruleset's definitions from the authorable library | #112 |
| Ruleset primitives are ruleset data shown as one combined page per rules type, with an anchor per primitive. Ruleset extensions are authored entries shown as cards, listed on an Extensions page beside the rules pages and at the bottom of each rules page. | The line falls between the basis and the custom additions, and applies to every rules type | #112 |
| In v1.1.0, only conditions and equipment take extensions. Glossary terms aren't authorable, and abilities, damage types, skills, creature types, and sizes stay closed lists. | Covers the simple house rules; P2 for the rest | #112 |
| v1.1.0 extension only adds. Modifying or replacing a rule, or adding a mechanic, waits for v1.2.0's house rules system. | Additive extensions are simple; rule changes need their own design | #112 |
| Equipment is one rules type with categories and nested sub-classifications, each group a linkable section. | Matches the SRD's grouping, and lets a base item name a group | #112 |
| Content types are cards (spells, items, creatures, feats, backgrounds) or pages (classes, subclasses, species). A page type is assembled from components: hidden, linked sub-entries viewed only through the parent's page. | A hierarchy by complexity; v1.2.0's encounters and dungeons extend it | #112 |
| `magic-item` is renamed `item`, through a migration that keeps every `id` and redirects the old URLs. | Magic items are items built on equipment; P9 | #112 |
| A ruleset primitive is one file under `rulesets/<ruleset>/rules/<type>/` holding `type`, `id`, `name`, and `stats`, validated like an entry. An extension's `stats` use the same schema, and keys and names are unique across a type's primitives, groups, and extensions. | P1, P3: one schema per type; P2 | #222 |
| Primitives and equipment groups are in the SRD manifest, so coverage proves the rules data complete. | P2 | #222 |
| Weapon properties and mastery properties are primitive-only rules types with keys of their own. | The Ammunition property and the Ammunition gear would collide in one key space | #222 |
| Rules pages are listed in `rules/pages.json`, with SRD chapter prose that isn't a primitive kept as page sections. The rest of the Equipment chapter (coins, lifestyle, food and lodging, hirelings, spellcasting services, using magic items, crafting) is an Equipment rules page, not primitives or glossary terms. | P4, P5: the whole chapter is in the library without inventing types for tables | #222 |
| Conditions are stored once, as condition primitives; the Glossary page lists each at its alphabetical place as a link to the Conditions page. | P3 | #222 |
| Equipment groups are a closed, ordered list in the ruleset; a primitive names its leaf group, and its category is derived from it. Melee Weapons and Ranged Weapons are union groups. | P3; Simple/Martial and Melee/Ranged cross | #222 |
| Equipment that comes in forms sharing one description is one primitive with `variants`; a variant isn't a link target. | Variants carry only cost and weight, and only a few mentions name one | #222 |
| A base item is structured links (`any` with optional `except`, or `oneOf`) worded by the template, using each group's qualifier. | P3, P6, and it reproduces every SRD base item word for word | #222 |
| A field that links to one rules type takes a typed ref whose key pattern allows only that type. | P2: a wrong-type link fails the schema | #222 |
| A condition's opening sentence is worded by the template from its name; only its titled effects are stored. | P6: all 15 SRD conditions share the sentence | #222 |
| Creature gear refs may target equipment and carry a `count`, printed as a plural with an added "s". | P5: "Javelins (6)" reads as printed | #222 |
| A mention links only where the target's name reproduces the text exactly. Conditions and equipment link at every mention; a glossary term at its first mention in each text field. | P5; readable rules text | #222 |
| Gap fill never adds a rules extension, so condition and equipment have no gap buckets. | Custom rules are deliberate additions, made by request | #222 |
| A renamed type lists its earlier keys under `formerly` in the registry. The site builds redirect pages for the old gallery and detail URLs (keeping the query and fragment), and print and gallery queries read an old key as the current one. Entries and refs use only current keys. | P4, P9: one registry key covers every old URL | #223 |
| The `item` type's display names are "Item" and "Items". | Match the key; items are still the SRD's magic items | #223 |
| The decision record keeps `magic-item` in rows that describe what was decided under that name. | It is history, not a description of the current library | #223 |
| Groups are a generic rules-data mechanism: any rules type may have `rules/<type>-groups.json`, and its members name a leaf group in `stats.group`. A union group may have a parent, which places it in that tree. | P4: equipment is the first user, not the only shape | #224 |
| `rules/pages.json` blocks are prose, a type's primitives, or a group's tree; a type with groups is shown only through group blocks. Every primitive and group appears on exactly one page. | P2: a primitive with no page would have a link with nowhere to land | #224 |
| A rules page's anchors are `<type>-<id>`. The Extensions page is `/<ruleset>/rules/extensions/`, so `extensions` is not a page id. | Anchors of two types on one page can't collide | #224 |
| Every registered ruleset's rules data is validated, whether or not an entry uses it. | P2 | #224 |
| A primitive's section renders its `stats` with the generic template's lines until its type gets a template; the generic lines render refs as links, for entries too. | P4: a new rules type renders with no code | #224 |
| The validator and index build take a rulesets root and a registry, so tests run a fixture ruleset. | Rules data is proven before any real rules type exists | #224 |
| Extension lists filter with a plain search box; rules pages join the header with the navigation task. | The layout and navigation are the UI's (#236, #237) | #224 |
| A condition card shows its summary like other cards; its effect names aren't a card field. | Showing them would need a facet of effect names, which filters nothing useful | #225 |
| A rules extension type has no `summaryField` and no `gapBuckets`; its registry entry sorts by name. | It has no key stat, and gap fill never adds one | #225 |
| Contagion's Poisoned mentions are linked with the conditions, as the spec's case; the link pass links every other mention. | Proves the case without starting the pass early (#228) | #225 |
| Rules data links only to rules data: a primitive's, group's, or page's link to an entry is an error, and page links must resolve. Mounts don't link their creatures, and the Equipment page names Identify and the rings in plain text. | The ruleset is the basis; linking down into the library would make every library depend on certain entries existing | #226 |
| A ruleset module's `derive` and `check` receive the ruleset's rules data. | Equipment's category comes from its group, and base items are checked against the groups and variants | #226 |
| Groups take a category `noun` and `sortBy` paths; armor prints by AC then cost through `sortBy`. A page's opening prose may have no title. | P4: the base item wording and the SRD's armor order are data, not code | #226 |
| The Spell Scroll and the Saddle are equipment with variants, like the foci; a variants table heads its first column "Variant". | Each shares one description across priced forms; the SRD's own column names vary by table | #226 |
| The Equipment page links the five category pages in a "Categories" section, and keeps the SRD's "Spellcasting" heading. The large-vehicle notes are the vehicles group's text, with run-in heads. | The page needs a way to the categories; group text has no headings | #226 |
| Equipment text and rules prose link each exact mention of a condition or equipment as they're transcribed; plurals and names inside a longer capitalized phrase stay plain, and "Ammunition" stays plain because it names the property. | Linking is part of authoring (#111) | #226 |
| Custom equipment filters by category, group, cost, and weapon damage type, sorts by cost, and has no gap buckets. Filters on weapon properties and mastery waited for the filter tree, and #322 added them. | Those facets are lists of refs, which need the tree's ref labels (#235) | #226 |
| Custom equipment filters by a weapon's properties and mastery, as ref facets labeled "Property" and "Mastery", which sit with "Damage type" in the tree's Weapon node. | The filter tree (#235) built the ref labels they waited for | #322 |
| A base item renders as linked segments in the item card's subtitle. | A link's text is a group's qualifier, which a `{ref:…}` token can't render | #226 |
| Glossary terms are the primitive-only rules type `glossary`, keys `glossary/<id>`: a term's name without its bracketed tag, the tag as a field, and its definition as one `text`, with the "See also" sentence as printed. The Glossary is the first rules page. | P3, P5: the tag is data, and the text reads word for word | #227 |
| A primitives block may cross-list other rules types: their primitives sit among its own by name as "Name [Type]", linked to their own page, without being placed there. The Glossary cross-lists the conditions. | P3: a condition is stored once; P4: the cross-listing is data | #227 |
| A primitive whose stats are only `text` and an optional `tag` renders as paragraphs, its tag in brackets after its name. | P4: the glossary needs no template | #227 |
| The glossary's run-in lists (the actions, areas of effect, conditions, and creature types), printed in columns, are bulleted lists in alphabetical order; its two-up tables (Object Armor Class, Water and Food Needs per Day) are single tables in reading order; the abbreviations are a list of bold abbreviations with their meanings. | The markdown subset has no columns, and the abbreviations have no printed header row | #227 |
| Glossary text is plain; its mentions of other terms, conditions, and equipment become links in the link pass. | One pass applies the link rule to every rules text (#228) | #227 |
| A gear ref's `count` lives in a shared `CountedRefOrText`, and the Gear line is markdown with each ref a link and a count as "{ref}s (n)". | The search index finds plain-text gear by the `RefOrText` family; the plural is the spec's "s" rule | #262 |
| The link pass leaves plain: sentence- and cell-initial capitals, names inside a longer capitalized name, table and column names, chapter-section cross-references, a creature's own action names, "Acid" (the damage type), and "Ammunition" (the property). A bulleted line that is exactly a name, and a quoted "See also" name, link. | Exact text alone over-links words that only look like rule names; P5 | #262 |
| The SRD manifest lists the rules data in a `rules` list: each primitive by rules type and exact name, transcribed from the PDF, and each group with `"group": true`, without tiers. `srd-coverage` reports them after the entries; `--tier` leaves them out. | P2: coverage proves the rules data complete, as it does the entries | #215 |
| `npm run a11y` checks every rules page and the Extensions page. A rules section's link lists use body text, like a detail page's Links, which meets the 24px target size. | WCAG 2.2 AA (2.5.8); the milestone added these pages | #215 |
| Page types have three component types: `class-feature` (for classes and subclasses alike), `class-option`, and `species-trait`, registered under `components` in `ruleset.json` with their allowed parents. A component's envelope drops `summary`, `description`, `tags`, and `image`. | One shape per kind of component; a component has no card to summarize | #229 |
| A component's id is its parent's id plus the slug of its name, with the level added where one parent prints a name twice. | Names like "Extra Attack" repeat across parents; no numeric suffixes | #229 |
| A parent lists its components in order by typed ref, and a component's parent is derived from that list; each component has exactly one parent. A subclass isn't a component: it names its class. | P3: order and parentage are stored once; a custom subclass leaves an SRD class unchanged | #229 |
| A back-link to a component reads "Parent › Component", and a parent's structural component lists aren't shown as links. | Many parents share component names; the page already shows its components | #229 |
| Components are in the SRD manifest with their parent key and no tier; feats and backgrounds are `simple`, species, classes, and subclasses `complex`. | P2: coverage proves each parent complete | #229 |
| A spell's `classes` become class refs, and a class's spell list is derived from them. A custom class adds SRD spells through its own `spells`, which a spell's card doesn't print. | P3: the list is stored once; P5: SRD spells and their cards stay unchanged | #229, #234 |
| A class derives its proficiency bonus, Class Features column, and spell slots per level: full casters from the Multiclass Spellcaster table, half casters at half their level rounded up, and pact casters from a Pact Magic table in `tables.json`. Its other columns are stored as printed. | P3; the rounding reproduces the Paladin's and Ranger's slots | #229 |
| A class feature lists every level it appears at, each with an optional note ("Mystic Arcanum (level 6 spell)"); a class lists its subclass levels, which bound its subclasses' features. | The Features table is derived, with no per-row text | #229 |
| Templates word the SRD's fixed sentences, now from the phrase book: a feat's "You gain the following benefits.", a species' trait intro (with an `intro` override for the Tiefling), a class's "Becoming a <Class> …" bullets and spell list intro, and "(see “Feats”)". | P5, P6: entries store only what varies | #229, #273 |
| A feat stores its category, prerequisite level and text, titled benefits or one text, and a Repeatable paragraph. A background stores three abilities, an origin feat ref, two skills, a tool ref, and starting equipment. A species stores its creature type, sizes with heights, speed, and traits. | Each field matches a part the SRD prints for the type | #229 |
| Classes and backgrounds share one starting-equipment shape: lettered options of counted refs or text, plus GP, worded in one house style with "and" before the last part. | One shape and one wording; the SRD's two chapters differ only in style | #229, #273 |
| Subclass features' spell lists, the Elven Lineages and Fiendish Legacies, and similar tables stay tables in text, with spell tokens. | A field is added only when a shape recurs; these tables differ | #229 |
| Feats fill gaps by category; backgrounds, species, classes, and subclasses come only by request. | Classes and subclasses are too large for gap fill; backgrounds and species have no natural axis | #229 |
| A component has its own envelope schema, `schemas/component.schema.json`, which the validator picks when the entry's ruleset lists its type under `components`. | P2: an unknown key such as `summary` still fails; no conditional envelope | #230 |
| A component's parent is the entry whose stats hold a `{ ref }` object to it; a `{ref:…}` token is a mention. | Ref objects sit only at typed fields, so a listing is exact; text can mention any component | #230 |
| The validator checks that a component's id starts with its parent's id and a hyphen, not the full slug; a name repeats within a parent only as the first id plus `-<number>`. | Entry ids aren't slug-checked either; the prefix is what keeps keys unique across parents | #230 |
| A page type's search text includes its components' names and text, in its order. | A search for a feature should find its class, since components have no records of their own | #230 |
| Components render after the parent's template through `EntryTemplate`, so the detail page, print, and PNG capture show them alike: a heading, then rules text or the generic lines. | P3, P6: one rendering for every mode | #230 |
| A page's Links merge its own and its components' links, without the links among its parts. Rules pages' back-links include components. | A component has no page, so its links show on its parent's | #230 |
| Components get no raw data file or export bundle; a page type's own bundle is unchanged. | Page types get Print and no Download in v1.1.0 (`export.md`, #115) | #230 |
| A ruleset module may have `checkLinks`, run once every ref resolves with each target's type and stats, for checks across entries: a background's feat must be an origin feat. | `check` sees one entry's stats; this rule reads another's | #231 |
| `checkLinks` also gets a name lookup: the key of the entry of a type with exactly a given name in the same ruleset. A creature spell written as text that exactly names a library spell is an error, since text is kept for SRD content the library lacks. | It's the ruleset's rule, so it sits with the other cross-entry checks, not the ruleset-blind ref stage | #354 |
| A background's coin option other than 50 GP is a warning, and a last option with items an error. | Every SRD background offers 50 GP; the coins-only option is part of the format | #231 |
| A starting-equipment item whose SRD primitive name reads differently in a list ("Clothes, Traveler's") is a token with display text, `{ref:equipment/clothes-travelers Traveler's Clothes}`. | P5: it reads as the SRD names it, and still links | #231, #273 |
| A registry facet may use the `ability` format, which reads an ability key by its full name from `tables.json`. | Backgrounds filter by ability score, stored as keys | #231 |
| `linking.md` is deleted: v1.0.0's link standard carries into v1.1.0 unchanged, and the first v1.1.0 types declare their link fields in `refs.ts` and their schemas. | Nothing in it remained to build | #231 |
| A template may place a page type's components itself (`PLACES_COMPONENTS`); the species page prints its traits as anchored, bold-italic titled paragraphs rather than generic sections. | P5, P6: the SRD prints traits as run-in paragraphs | #232 |
| The species page words "As a/an <Name>, …" with "an" before a vowel, and `intro` overrides it. | P6: eight of nine SRD species share the sentence | #232 |
| A ruleset module may have `deriveLinked`, values that read other entries, which the site merges into an entry's derived values: a class's Class Features column, spell list, and subclasses. | `derive` sees one entry's stats; these read its components, the spells, and the subclasses | #233 |
| `check` receives whether the entry is an SRD entry, for the error on an SRD class with `spells`. | That rule depends on provenance, which a type's stats don't hold | #233 |
| The class page prints its Features table and spell list as titled pipe tables, with each feature and spell a link, and the slot columns headed "Level 1 Slots" … in place of the SRD's grouped "Spell Slots per Spell Level" header. | P3: one table style; a pipe table has one header row | #233 |
| At a level that has both class features and a later subclass level, the Class Features column prints "Subclass feature" after the features. | No SRD class has such a level; a custom one reads features first, as the first subclass level does | #233 |
| The class page heads its Core Traits lines "Core <Class> Traits" and its subclasses "<Class> Subclasses"; the subclass page's heading is plain text, and it links its class through Links ("Subclass of"). | The SRD prints the traits as a titled table and has no subclass list; a heading isn't a link | #233 |
| The hit die and casting progression read through the phrase book's `hitDie` ("D6") and `spellcastingProgression` ("Full", "Half", "Pact") vocabularies. | A value reads the same on a card, in a filter, and on its page | #233 |
| The class fixtures are the SRD Sorcerer and Draconic Sorcery in full; the Warlock's, Paladin's, and Barbarian's cases are tested as derivations. Matching every SRD class's table and spell list is the import's (#234). | The Sorcerer holds most cases; the import transcribes the rest | #233 |
| The SRD manifest lists components in their own `components` list by type, name, and parent key, and a name a parent prints twice is listed twice; coverage matches by count. | A key of type, name, and parent repeats for Improved Brutal Strike; a level in the record would duplicate the component's own data | #234 |
| Where an SRD spell entry names a class whose printed list omits it (*Phantasmal Force*, *Mind Spike*), the class derives the spell, and the SRD check lists the case as an inconsistency. | P5: the spell card is reproduced as printed; the list is derived from it | #234 |
| The example test library holds abbreviated Sorcerer and Wizard classes for Frost Lance, and `tempLibrary` adds a stand-in for each SRD caster class a test's spells name but its library lacks. | A spell's class refs must resolve; a stand-in brings no refs of its own | #234 |
| A test that swaps a library type for fixtures loads the library through `libraryWithout`, which drops the library entries that link to a removed entry the fixtures don't replace, and `tempLibrary` copies the library's map diagrams. | A new link in content can't leave a test's library unresolved; the validation already reports a character whose refs don't resolve, so derivation keeps its throw | #521 |
| `types.md` is removed with Milestone 4. Its last unbuilt part, the facets over refs (condition immunities, spell classes, a background's feat, a subclass's class), moves to `ui.md`'s filter tree, which builds them (#235). | The types are built; what remains is the filter tree's work | #216 |
| Search text reads every ref in `stats` by its target's name, whatever its field, and plain text only at `RefOrText` fields; a parent's refs to its own components aren't read again, since each component's part of the text starts with its name. | Typed refs added nothing, so "magic initiate" didn't find Acolyte; a name read twice adds no match | #319 |
| A subclass's features are checked for level order by each feature's first level, with the class's check and message, whether or not its class resolves. | P3: one rule for both lists; the order doesn't depend on the class | #319 |
| `srd-coverage` reads the library through `validateLibrary()`, and the ruleset's rules and component types through its module, instead of re-reading the files; it fails while validation has errors, as `build:index` does. | P3: one reading of components' parents and the rules data; P2: an entry that fails validation would otherwise read as missing | #319 |
| `ruleset.json` drops `label`, `srdVersion`, and `attribution`, and `config/types.json` drops `attribution`: nothing read them. A ruleset's display label is the registry's, and its attribution statement is written where it shows rather than looked up by key. | P3: one label, and no key that claims a lookup nothing makes; a key-driven statement would be machinery for a single ruleset, whose licensing review sets the wording and placement anyway | #319 |
| An ID's slug drops apostrophes ("Hunter's Mark" is `hunters-mark`), as every SRD entry and the Open5e importer already did; the five items generated with `-s-` ids keep them. The validator doesn't compare an ID with its name, since a renamed entry keeps its ID. | The docs' wording allowed both spellings; IDs never change | #350 |
| A test that loads the whole library only so its fixtures' links resolve checks warnings on its fixtures alone. | The library's warnings, such as an authored DC, are notes for each entry's reviewer, not failures | #350 |
| On an SRD entry's page, links to homebrew move from Links to a Homebrew section after it, under the same labels; a rules page lists them under a "Homebrew" label after each primitive's links. An SRD class's derived spell list and subclasses take only SRD entries, so its custom spells and subclasses show as Homebrew links ("Spells", "Subclasses") rather than in its tables. One line, SRD or not, until homebrew is filtered by volume (#353). | P5: SRD pages read as the SRD; the owner wants homebrew linked from them but apart. Back-refs already hold every homebrew entry that names the page, so one generic section covers every type | #352 |

### Wording

| Decision | Why | Source |
|---|---|---|
| The site is a web reference built on the SRD, not a facsimile of the print book. SRD fidelity means the same rules and meaning: a difference a player wouldn't play differently is style, and allowed. | The SRD was written for print; custom content, the site's main purpose, needs one house style | #273 |
| Allowed SRD adaptations: form (casing, list punctuation, quotes, run-in heads, table layout), connective wording composed from fields, print cross-references replaced by links, and link display text. Changing a number, rules term, condition, scope, or name, or dropping or adding a rules sentence, is not. | A bright line between style and meaning that review can apply | #273 |
| The SRD attribution states that the material is adapted, in the full statement and the short form. | CC-BY 4.0 requires indicating that licensed material was modified | #273 |
| All composed text goes through one wording layer: ruleset-independent grammar in `lib/wording/` (phrases, casing, lists, plurals, articles) and a per-ruleset phrase book of sentences and vocabulary. Type modules only compose, and a test enforces it. | P3, P4: each phrasing rule once; new types add data | #273 |
| Composed text is a `Phrase`, a list of plain and link parts, rendered to markdown or plain text, replacing plain strings, ad hoc markdown, and base item segments. | One form for every consumer | #273 |
| A link token may carry display text after a space, `{ref:<key> <text>}`, in stored and composed text. A `|`, as first designed, would split a table cell. | A link's words sometimes differ from its target's name: a group's qualifier, "Traveler's Clothes" | #273 |
| Facet formats read the phrase book's vocabulary. | A value reads the same on a card, in a filter, and on its page | #273 |

### UI

| Decision | Why | Source |
|---|---|---|
| The design criteria: one place for all content, fast lookup, easy export, and equal support for phones, tablets, and laptops. | The site is a DM's resource for lookup and session prep | #113 |
| The top bar is Library, Rulesets, About, Contribute. The Library is one gallery whose filters do the navigating; Rulesets holds the rules pages and the Extensions page. | Filters already navigate; rules and content are the big split | #113 |
| The old per-ruleset and per-type gallery URLs redirect to the Library with their filter. | P9: stable URLs | #113 |
| Filters are a nested accordion checkbox tree following the schema, in a sidebar on desktop and a collapsible container on phones and tablets, with search on top. | v1.0.0's filter pills took too much space on everything but desktop | #113 |
| Export is one Download and one Print button, each opening the device's own dialog. | Easy export; fewer controls | #113 |
| Card entries keep their own detail pages with back-navigation. Long pages use accordion sections with a jump-to table of contents, and a link opens its section. | Compartmentalized pages; fast lookup within long pages | #113 |
| Print stacks entries by default; the one-entry-per-page mode is removed. | Fewer pages for session prep | #113 |
| Every UI PR shows screenshots at 390, 820, and 1440px. Accessibility moves from per-PR CI to one WCAG 2.2 AA review at the end of each milestone. | Layout is the per-PR risk; a per-PR accessibility run isn't needed. Changes how P10 is checked | #113 |
| One palette for the whole site: no light and dark themes, and no theme switch. | One look to design, check, and print[^style] | #113 |
| The Library is at `/`, Rulesets at `/rulesets/`, and Contribute links to the repository. | P9: the home URL keeps working and is the Library | #236 |
| A `ruleset` filter (`f.ruleset`) joins the type filter; its node shows only with more than one ruleset, or when it filters. `/<ruleset>/` redirects to it. | The Library spans rulesets; with one ruleset the node is noise | #236 |
| A type's old gallery redirects with its type and ruleset filters and its registry `defaultSort`, and a checked type opens its `defaultFilters`, so the old view survives the move. A detail page's type link goes to the same view. | P9: an old link opens the view it showed; the registry keys keep a use | #236 |
| A redirect adds the old URL's query after the target's, so the reader's own parameters win. | P9: a bookmarked filtered gallery keeps its filters | #236 |
| The filter menu is a sidebar from a `64rem` viewport up; below that, phones and tablets (820px included) get the closed container. | Tablets read as phones per the spec; a 16rem sidebar leaves too little room for cards below 64rem | #236 |
| The axe run moves out of per-PR CI to a job on the PR that closes a milestone, marked by a hand-added `milestone` label. | A per-PR run isn't needed; a label is explicit and re-runs `validate` | #212 |
| The filter tree nests a type's facets by their registry paths: facets that share a field below `stats` or `derived` sit in a node labeled from the field's key; a field holding one facet adds no node. | "Following the schema" with no new registry key; `stats.ac.value` shouldn't read as "Ac › AC" | #235 |
| The tree keeps v1.0.0's filter semantics and URL form: one filter per path, OR within it and AND across paths, so a path two types share is one filter shown under each type. A type is a checkbox for `f.type`. | The pilot's "done when" keeps URL state as in v1.0.0; per-type filters would change every link | #235 |
| A ref facet is marked `"ref": true`; the index lifts its values as keys, and the island gets the targets' names from the build. | Condition primitives aren't in `library.json`, so names can't come from the records alone | #235 |
| Equipment's group is a `"groups": true` facet whose values nest as the groups file does, and a group matches every leaf in it; `derived.category` is no longer a facet, being the tree's top level. Categories read by `noun`, groups by `qualifier`, else by name. | Equipment › Weapon › Martial without a second, overlapping Category filter; the labels are the groups' own short forms | #235 |
| Creatures gain damage and condition immunity facets, which share the Immunities node. Spells' Classes filter reads `stats.classes`, and the derived class ids are removed. Subclasses filter, show, and sort by their class, and backgrounds filter by and show their feat. | The spec's facets over refs; the derived list was a stopgap until ref labels | #235 |
| A facet node shows only when some entry of its type has a value or it's active; a type shows only when the route has entries of it. Default filters start open on a type route only. | v1.0.0 showed default filters only with values; on routes spanning types, every open default would bury the type list | #235 |
| A type's count is its entries among the results, so checking a type leaves every unchecked type at 0. | The owner's expectation in #296; the old count, what checking a type adds, read as stale | #296 |
| On a path two types share, an enum value shows checked, and opens its node, only under the types whose entries have it; a value no entry has shows under each, so it can be cleared. A shared range opens only under a checked type, or under each when no type is checked. | Checking a value under one type changed another's part of the tree (#296); a range value can't say which type it was set under, and from a link with no type checked it filters every type | #296 |
| An accordion section is a native `<details>` with its heading inside the `<summary>`; a small script opens the sections around a link's target and scrolls to it, and opens every section to print the page. Print and PNG capture render the sections as plain, open sections. | Works without JavaScript, and browsers search inside closed sections; print and capture must show everything | #237 |
| Every primitive and component is its own section, and so is each titled prose section at a page's top level, with its subsections inside. A group, Class Features, and an option list stay open as a heading over their members' sections. | One section per thing a link targets, so a link opens only what it points at; a group heading and its intro are context, not content | #237 |
| The table of contents lists every top-level section, with a group's subgroups and a class's features and options nested under their heading, and leaves out cross-listed primitives. Titled sections that aren't a primitive, group, or component are anchored at `section-<slug>`. | Jumps straight to what a DM looks up; a cross-listed primitive lives on its own page; the prefix keeps clear of `<type>-<id>` anchors | #237 |
| A class's Features table, a page's untitled opening prose, and a species' lines stay outside the sections. | They're the overview a reader opens the page for | #237 |
| At narrow widths a property line's label wraps before its value overflows, and an entry's heading may break after a slash ("Antipathy/" then "Sympathy"), not mid-word. | WCAG reflow at 320px; a break at the slash keeps both words whole | #299 |
| The token contrast test is removed, not kept on demand: axe checks rendered contrast on milestone PRs, and the milestone review checks the token pairs. Its reduced-motion checks aren't contrast and stay in `npm test` as `tests/site/motion.test.ts`. | The spec takes contrast out of CI; an unrun test rots | #239 |
| `npm run snapshots` captures each page at 390, 820, and 1440px wide (800px high, full-page) as `<page>-<width>.png`, replacing the single 1280 × 800 capture. | One command gives a UI PR its screenshots; the spec sets only the widths | #239 |
| The milestone review is filed by the session that opens the milestone PR, as a `test` issue under the Testing backlog with Pages, Checks, and Done when, as #267 and #288 were. | Keeps the reviews alike and filed when the milestone's scope is fresh | #239 |
| A range input filters only on text that reads as a number or is empty, keeping the other bound as filtered. Its text isn't rewritten while it has focus, and shows the filter's value once focus leaves. | Typing `1/8` or `1.5` passes through text that doesn't parse; once the reader leaves, the box says what filters | #319 |
| Component behavior in the browser (typing, focus) is tested by rendering with Preact into happy-dom, set per test file with `// @vitest-environment happy-dom`; other suites stay in Node. | A maintained DOM over a hand-written one; the owner approved the dependency | #319 |
| UI work gets its accessibility review at the end of its milestone. UI work outside a milestone, such as a track's, is flagged for the next one: the session that opens its `ui` PR files a `test` issue under the Accessibility review backlog, a tracking issue kept like the Testing backlog, and the next milestone review takes up every open one. | Tracks have no milestones, so their UI would get neither the a11y job nor a review; one repo-wide rule, not case by case | #319 |
| The milestone review stays a Testing backlog check; the Accessibility review backlog holds only UI work waiting for a review. | The review is a human check like the rest of the Testing backlog; the backlog is what the next review covers | #319 |
| An Accessibility review backlog item is a list item in the backlog issue's body, not a sub-issue. The next milestone review moves the items into its own checklist and clears them from the backlog. | One issue to read and edit; the items close with the review that covers them, not one by one | #378 |
| A filter tree node's default open state applies once, when the tree first shows from the URL. After that only its own disclosure opens or closes it: checking a type or value, or clearing filters, never opens or closes a node. | Every control in the tree is a discrete interaction, with no ripple elsewhere in the tree; a link still opens the view it names | #342 |
| Every page keeps the scrollbar's room (`scrollbar-gutter: stable` on `html`), not only the Library. | The filter menu stays put as filtering changes the page's height; the same rule keeps the shell from shifting between pages | #342 |

### Export

| Decision | Why | Source |
|---|---|---|
| Export serves three lanes: data for other software, digital files for chat, and paper for the table. Print and PNG carry over from v1.0.0. | Already cover the file and paper lanes | #115 |
| No dynamic API in v1.1.0. The data lane is file downloads, with translators for VTT and site formats; the static entry files and `library.json` stay as an informal read-only feed. | Targets import files; P1 | #115 |
| One-click PDF is dropped; Print uses the device's print dialog. | Same number of steps in practice; fewer controls | #115 |
| Print layout adapts to the paper chosen in the print dialog, replacing the page size choice. | The size dropdown is gone | #115 |
| Print has two layouts split at one breakpoint, 6.5in of printed page width: wide (two columns, 9.5pt, 0.5in margin) and narrow (one column, 8pt, 0.3in margin). The narrow layout takes v1.0.0's 4 × 6 density, so Half-Letter prints slightly smaller than v1.0.0's. The breakpoint and margins live in `tokens/print.css`. | One breakpoint gives the spec's two layouts; 6.5in falls between narrow pages and wide pages' printable widths, however a browser measures; `@page` margins can sit in a width media query, so a card keeps a narrow margin | #243 |
| A stale `size` parameter in a print URL is ignored. | Old links still print | #243 |
| Exporters are of two kinds, `print` (the Print button) and `download` (a format in Download's menu); Download's formats follow `config/export.json` order, now PNG then JSON. | The controls are data-driven, so a translator is one more `download` module (P4); the order matches the stage spec's "PNG, JSON, translators" | #244 |
| Download's menu is a disclosure (a button with `aria-expanded` over a list of buttons), not an ARIA menu. | A short list of formats needs no roving focus; Escape and focus leaving close it | #244 |
| A page type prints through the print view; a rules page, which isn't an entry and has no print fragment, prints the page itself with the browser's print, its accordion opening every section first. The Extensions page has no Print. | The print view already renders a page type with every section open; a rules page already opens its sections on print | #244 |
| A page type's detail page has no PNG capture source. | It has no Download, so the source would be dead weight (P11) | #244 |
| Download opens a small format menu (PNG, JSON, translators), offering only the formats for its scope. | A save dialog's file-type list works only in Chromium | #115 |
| Page types and rules pages get Print, not Download; printing one expands every section. | Download is for card entries | #115 |
| The print view is given the build's facet data by the helper the Library's island uses, `libraryFacetData`, and a print run takes it as a required argument, with no empty default. | P3; the empty default is what lost the groups and ref names from a print view's gallery query | #319 |
| An exporter declares `keysOnly` when it reads only entries' ruleset, type, and id, and a set action then runs it on the gallery's records without fetching export bundles. Print and JSON declare it; JSON fetches its raw files itself. | P11: Print needs only keys, and JSON fetched every bundle and then every raw file | #319 |

### Translators

| Decision | Why | Source |
|---|---|---|
| Translators cover open sources only, in order: Open5e, Foundry VTT's dnd5e system, and the 5e.tools homebrew format (schema only). No licensed content is imported. | P5; closed formats can't be targeted | #116 |
| Each translator is a two-way module: export to the target format, import from it. | One module per format keeps both directions consistent | #116 |
| Import runs from a file attached to an issue: a routine runs the translator as a script within the `generate` workflow and opens a content PR. | P7: every import is reviewed; authors publishing comes later | #116 |
| What doesn't translate is skipped and reported: in the content PR on import, and on the site after the download on export. | Never guess a mapping | #116 |
| Translators are tested by an export-then-import round trip over the library and by each target's published schema in CI; real importers are checked by hand in the Testing backlog. | P8 | #116 |
| The translator and export areas can be combined. | Translators are exporters behind Download | #115, #116 |
| Import is for authoring compatibility: an author's Creative Commons homebrew comes in as custom entries. Non-CC content is rejected, and SRD content isn't imported from any target. | SRD entries come from the official PDF (P5); an author's own non-CC work on written consent is later (#118) | #245 |
| Import issues have their own template and `import` label, and a run-order step after revise requests and before content requests. Like content requests, they're batched into one content PR, with the skip list grouped by issue. | Fewer PRs to review; each issue's skips stay readable | #245 |
| When an imported number disagrees with what the ruleset derives, the ruleset wins: import writes no `adjust` and lists the mismatch. | `adjust` is for deliberate deviations (P3) | #245 |
| Open5e covers creature, spell, item, condition, and equipment. Structured refs map to its fields, and refs in text become plain names, reported. Import resolves only exact names in structured fields, and writes inputs from its derived numbers. | Never guess a mapping | #245 |
| Translators live in `site/src/translators/`, beside the exporters, so export reuses the stat block composers and import runs from a script with `tsx`. An exporter wraps a translator's export side and resolves with its skip report, which the place that ran it lists under its status line. | One text for the site and the target (P3) | #246 |
| An exporter may name the entry types it offers; a detail page's Download menu shows a translator only for those, and a set export skips and reports the rest. | A feat's page shouldn't offer a format that can't hold it | #246 |
| Export bundles carry the names of the entries and rules an entry links to, so a translator writes a link as its target's name in the browser without the whole library. | Bundles are what set exports receive (#58) | #246 |
| An Open5e file is one object of record lists keyed by Open5e endpoint (`creatures`, `spells`, `magicitems`, `conditions`, `items`), for one entry or a set. Records are keyed under the library as its own Open5e document, `ttrpg-library_<id>`. Import also takes a single record, a list, or a page of API results. | One shape to import; Open5e keys records by document | #246 |
| Open5e records are checked against the API's published OpenAPI schema, vendored. Where the live API and the schema disagree (nulls for related records it lacks, integer speeds, missing readOnly fields, an action's cross-references as an object), the export follows the live API and the check carries a listed correction backed by a fixture taken from the API. | Consumers read what the API serves; each correction is evidence-based | #246 |
| Creature traits and actions export as their SRD 5.2 stat block text, labels in italics, as the site prints them; import reads that form and Open5e's own plain form. Each parsed action is rendered again and kept structured only if it reproduces its source text; otherwise it stays as text and is listed. | Parsing is checked, not trusted | #246 |
| When several abilities give an imported attack bonus, DC, or damage modifier, import picks Strength for a melee attack, Dexterity for a ranged one, and Constitution for a save DC, then table order; a damage modifier prefers the action's ability. Export reports an entry whose stored ability differs from that choice. | Every tied ability derives the same number; the report keeps the round trip honest | #246 |
| An escape DC or an ability check's DC in imported prose is authored (`{dc=<n>}`); any other DC an ability derives becomes `{dc:<ability>}`. | The text token rules (docs/rulesets.md#text-tokens) | #246 |
| Legendary actions don't import from Open5e, which has no field for their uses; an item whose rarity varies doesn't export, since Open5e has no such rarity; a weapon whose record doesn't say melee or ranged doesn't import. Each is listed. | Never guess a required value | #246 |
| An exported magic item or equipment without a size takes Open5e's default, Tiny, and a magic item's weight `0.000`, as Open5e gives its SRD items. | The schema requires a size; this matches Open5e's own data | #246 |
| Licenses for outside material come from one source allowlist, `config/licenses.json`, keyed by kind (`import`, `art`), extended by a dev PR rather than decided case by case. Imports take CC0 and CC-BY in any version; NC, ND, and SA works are rejected. | CC-BY-4.0 content can't take NC, ND, or SA material; matches the art rule (#117) | #247 |
| An imported entry sets `meta.source.kind: import` and a `meta.source.license` block (allowlist id, author, source URL), and each source gets an adapted-work line in `ATTRIBUTION.md`. | CC-BY requires credit and notice of modification; provenance stays on the entry | #247 |
| A content PR may change `ATTRIBUTION.md` as well as `content/**` and `assets/images/**`, so an import's content PR can add its work's credit line. | The spec has the content PR add the line; the lane rule allowed only content paths | #247 |
| The import issue's "source and license" is four required fields: the work's title, its author, its source URL, and a license dropdown of the `import` ids in `config/licenses.json`, which a test keeps equal. | ATTRIBUTION.md names the work and the license block needs author and URL; a dropdown can't name a license the allowlist lacks | #247 |
| `npm run import` writes the entries, `meta`, `tags` (`defaults.tags` plus `author`, a conventional key), and a drafted summary that the `generate` skill rewrites; the script's skip list is printed per issue for the PR body. | Imported records have no summary, and a script can't write one in the type's voice; the entries still validate as written | #247 |
| The import script skips, rather than fails on, a record whose name is an SRD name of any type (the SRD manifest's names, ignoring case), a name or id the library or the batch already has in its type, or a blocklisted term. SRD proper nouns have no list, so the routine removes those entries by reading them, and lists them. | Skipping and listing is what the spec asks for SRD names; a failing batch would block every other record | #247 |
| A rejected license is final; an unknown format, a ruleset the format doesn't map, or an unreadable file is a `needs-info` question. Import batches go on `gen/import-<issue-numbers>-<YYYYMMDD>` and the run-order steps after revise requests renumber (import 4, content 5, gap fill 6, ambiguity 7, stale claims 8). | Only the license is outside the author's control to fix; the prefix keeps the import PR apart from the content-request PR the same run opens | #247 |
| `public-domain`'s legal-code URL is Creative Commons' Public Domain Mark 1.0, the one id with no license text of its own. | Every allowlist id lists a URL | #247 |
| Translators read `{ref:…}` tokens with the validator's parser, so one the validator calls malformed stays as written in an export and isn't reported as a link, as the site's renderer leaves it. | P3: one parser; only invalid text reads differently | #319 |
| Open5e's ability keys (`strength`) are the phrase book's ability names in lowercase, rather than a table of their own. | P3: the names are the phrase book's; the vendored Open5e schema check catches a mismatch | #319 |
| The index reads `{ref:…}` tokens through `replaceRefTokens`, and search text drops a malformed one as it drops every other token. | P3: one parser. A malformed token fails validation, so no index is built from one; its key isn't words | #322 |
| An Open5e record keyed `ttrpg-library_<id>` imports with that id; any other record's id is its name's slug. | An exported entry round-trips as itself, whatever its id's spelling; IDs never change | #350 |
| The Open5e round-trip test compares a creature's `saveProficiencies` as a set. | The ruleset reads them as a set, and Open5e keys saves by ability, so their order isn't carried | #350 |

### Art

| Decision | Why | Source |
|---|---|---|
| Art is late-1800s and early-1900s public domain or CC book illustration and architectural drawing, lightly processed to monochrome or a tint. | Art that is actually available | #117 |
| Images stay in the repo under `assets/images/`; no external hosting. | Processed line art is small; P1 and PR review stay intact | #117 |
| Art is lightly processed: cropped, monochrome, and tinted by CSS at display time. | One file serves every accent, and files stay small | #117 |
| Art is used if its source marks it public domain, CC0, or CC-BY, or if the skill judges it public domain from creator and date (US publication before 1931, or a creator dead over 70 years), with the reasoning recorded. A denylist of protected collections and estates is never retrieved from. | Most wanted art predates 1931; some collections are protected regardless of age | #117 |
| An `art` skill retrieves, checks, processes, and posts candidates. It is tuned on a `spike/` branch through a private claude.ai review page where the owner rates each candidate Good, OK, or Rejected with a note, and the next session updates the skill from the ratings. | Iteration narrows in on the right images without downloading or typing lists | #117 |
| For the v1.1.0 build, the tuned skill opens a content PR with the Good-rated images. Later, art comes with content or is added afterwards; when content passes but its art is denied, the two are split and the request issue gets a comment. | Art has its own review criteria; P7 | #117 |

[^style]: v1.1.0 planned a style redesign (#114, Milestone 6 #218) built from the owner's style package. It was scrapped before it was built: the site keeps v1.0.0's style, and v1.1.0 has no style area.
| The active dev queue is the one open tracking issue labeled `queue`: the current milestone, or, with no open milestone, a "<version> Spot Fixes" issue named for the latest release's tag (the latest spec's version if there is no release), created if missing. Tracks are side queues, picked after it, and never carry the label. | Without an open milestone, new dev issues had no parent and sat unplaced; a label makes the active queue findable | #357, replaced in the Orchestration decisions below |

## v1.1.0 Spot Fixes

### Source and author

| Decision | Why | Source |
|---|---|---|
| Each ruleset names its `publisher` in `ruleset.json` (`dnd-5e-2024`: Wizards of the Coast). Every entry has a required `author` and an optional `source`, top-level envelope fields beside `ruleset`, which stays a plain string. | Each ruleset is a published foundation with extensions; the path, refs, and URLs key on the `ruleset` string | #366 |
| `author: "publisher"` marks official content, and every other author is homebrew. `isOfficial` in `rulesets/module.ts` is the one place they are told apart; the publisher is never written by name. | One derivation, no drift between a name and a marker | #366 |
| `meta.source.srd` is retired in favor of `isOfficial`: the site publishes official content only where it is licensed, so official and licensed are one line. For `dnd-5e-2024` that is the SRD, with `source: "SRD 5.2"`. | The marker was specific to one ruleset | #366 |
| `source` and `author` are no longer tags; the schema rejects them in `tags`, in content and in default tags. A request's `source:` or `author:` tag line sets the field instead. | They belong to the ruleset, not to open organization | #366 |
| A component takes its parent's `source` and `author`; an import's `source` is the work's title and its `author` the work's author, matching its license block. | A component is part of its parent; an imported work is its own source | #366 |
| Custom entries default to `author: "bardic-inspiration"` and no `source` (`config/defaults.json`). | The library's own homebrew; a collection is named per request | #366 |
| The Open5e export skips `source` and `author`, which have no Open5e field. | Never guess a mapping | #366 |

### Library filters

| Decision | Why | Source |
|---|---|---|
| The Ruleset node is always first in the filter tree. Each ruleset in it is a checkbox, like a type, holding its Source and Author filters over its own entries; neither shows under Tags. | Source and author belong to the ruleset; one ruleset still shows where entries come from | #367 |
| An author of `"publisher"` reads as the ruleset's publisher in the tree, per ruleset. Source and author aren't sort choices, and `library.json` records carry both. | The stored sentinel means nothing to a reader; sorts stay facets | #367 |
| The sort menu offers the facets of the types the ruleset and type filters allow, all of them when no type is checked; other facet filters don't narrow it. A path checked types share is one choice. | Sorts come from the registry, not from which entries happen to match (P4) | #368 |
| When filters drop the chosen sort from the menu, the sort returns to `name:asc`, and a URL's sort the filters don't offer is ignored. | One view has one URL; a hidden sort would order results by a value the menu can't show | #368 |
| A ruleset's official sources are pinned above its other sources in the Source filter, each part keeping its order. A source is official when official content carries it. | Official material is the foundation the homebrew builds on; one official entry is enough to mark the work it belongs to | #375 |
| The `dnd-5e-2024` ruleset is labeled "D&D 5e"; "SRD 5.2" names only the source. | The ruleset holds homebrew too, which isn't part of the SRD | #375 |
| The ruleset, source, and author filters are their own set at the top of the filter menu, divided by a break line, and additive: an entry is in the results when it matches any checked one, and the type, facet, and tag filters narrow that. With nothing in the set checked, nothing shows. | The set chooses which material is in play; the rest searches within it | #380 |
| A fresh Library has the author `"publisher"` checked, so it shows each ruleset's official content. With several rulesets there is no current one to pick, so every ruleset's official content shows. | Official content by default, with one marker that already exists (`isOfficial`) | #380 |
| The URL carries the ruleset set only when it differs from the default; a query naming any part of it sets the whole set, and `f.ruleset=` with no value is an empty set. Old gallery links (`/<ruleset>/`) keep `f.ruleset`, so they show the whole ruleset, homebrew included. | One view has one URL, and old links keep showing what they showed | #380 |
| A ruleset, source, or author counts what checking it adds: its entries under the search and the other filters, ignoring the rest of the set. Clear filters returns the set to its default instead of emptying it. | An additive checkbox's count is what it adds; clearing shouldn't leave an empty Library | #380 |
| The Ruleset node always starts open, so a fresh Library shows why only official content is listed. | The default narrows the results; the reader should see it | #380 |
| The type filter's values are `<ruleset>/<type>`, with that ruleset's type label, in the URL and the redirects from old galleries. A bare type id still reads as that type in every ruleset, and a former key, bare or qualified, as the current one. Gallery URLs leave `/` unencoded. | The site follows the data's hierarchy, where a ruleset holds its types, so two rulesets' `creature` stay apart; old links keep working (P9) | #388 |
| A path two types share stays one filter, but each record reads it by its own type's facet: labels, sort order, and groups. | The filter's URL form is unchanged, and no type reads another's vocabulary | #388 |

### Library cards

| Decision | Why | Source |
|---|---|---|
| A card's source badge shows the full source name, wrapping inside a square-cornered badge when it's longer than the line. Tried at 320, 390, 820, and 1440px against truncation with an ellipsis and the full name on hover ("Bardic's Co…") and an initialism ("BCTF"). | The full name fits on one line at every width the library's sources need. Truncation and initialisms hide the name from sighted keyboard users, since a badge takes no focus, and no other part of the card or detail page shows the source | #379 |
| The source badge comes first in the badge list and is neutral (muted text and border), not accented. | Where an entry comes from reads before what it is, without being mistaken for a type or rarity | #379 |
| An official card's star sits in a fixed column beside the name that every card keeps, empty on homebrew cards. It is named "Official" (`role="img"`) and filled in the accent color. | A name wraps the same on every card, so nothing shifts sideways; the star is a shape with a name, never color alone | #379 |

### Fixture rulesets

| Decision | Why | Source |
|---|---|---|
| Two original rulesets, Starships & Galaxies (d10 and d100, base 10) and Elementals (a chip-cost card game whose key numbers are powers of 4), are test fixtures in `tests/fixtures/originals/`, with their own registry, never on the site. | The site's mechanics are tested against more than `dnd-5e-2024`, without the fixtures becoming content | #369 |
| The generic tests run against them in `npm test`; their own tests run apart, in `npm run test:originals` and a CI job that runs only when they change or a milestone closes. | Generic code can't drift toward one ruleset, and work on `dnd-5e-2024` isn't slowed or blocked by another ruleset's rules | #369 |
| `galleryConfig` takes each ruleset's phrase book as an optional argument, the repo's by default. | P4: a ruleset outside `rulesets/` reads its facet values by its own vocabulary, as `loadLibrary` already takes its module | #369 |
| A browsable site build of the fixture rulesets is a separate step, after the tests. | The site reads `content/`, `rulesets/`, and `config/types.json` from fixed paths; pointing it elsewhere touches every page | #369 |
| The site reads its library through a `@library` import alias, set from `LIBRARY_ROOT` (the repo when unset), and another library builds into `site/public-<name>/` and `site/dist-<name>/`. | P3: one switch moves every read of the library, and the fixture build never overwrites the library's index or site | #387 |
| The fixture registry moves to `tests/fixtures/originals/config/types.json`, so the fixtures are laid out as the repo is. | P4: any folder laid out as the repo is can be a library root, with no per-library paths in code | #387 |
| The style guide is only in the repo's own build, added as an injected route. | It renders the repo's `dnd-5e-2024` example fixtures and registry, which another library doesn't have; the tokens it shows are the same in every build | #387 |
| The build and every npm script run on Linux and Windows; a script sets a variable or touches files through a Node script, never shell syntax, and a test checks the npm scripts for shell-specific syntax. | P8: CI runs only on Linux, so without a check a Windows break goes unseen until someone runs the build there | #392 |
| The generic template lists an entry's derived values after its `stats`, in the same definition list, each labeled from its key as a stored value is, in the order the ruleset's module returns them. | P6, P3: one labeling rule for every value on a generic page, and the module's order is the one place a ruleset says how its values read; a fixture's derived values were on cards but not on its page | #389 |
| Text tokens join the ruleset module contract as an optional `renderTokens(type, text, derived)`. It renders from the entry's derived values, not its stats, and each ruleset validates its own tokens in `check`. The generic template renders every text in `stats` through it, not `description` or derived values; `dnd-5e-2024`'s own templates keep calling `tokens.ts` directly. | Owner's call (#389): another ruleset can show a derived value in prose. P3: a token shows only what the module derived, with no second derivation, and the rules data a derivation reads is already applied | #389 |
| Each ruleset in the Ruleset node holds two groups: Source and author, then Types, its types. The Tags stay below the break line. Each ruleset and its Types start open; the Source and author group opens only around an active filter. A type shows under its ruleset whether or not the ruleset set holds it, counting 0 when out of it. The group is named Types, not Rules, which names the rules pages. | Owner's call (#395): source and author are the ruleset's metadata, and its types are its content, so they don't share one list. The tree follows the data, which nests a type in its ruleset, and two rulesets' types of the same label read apart; types stay in view at the start as they did at the top level | #395 |
| An exporter's `types` are `<ruleset>/<type>` keys, and the detail page passes its entry's ruleset and type; the translator keeps its own ruleset and bare types. `typeKey` moves to `site/src/lib/type-key.ts`, so the exporters share it without loading the gallery's config. | A bare type id offered Open5e on another ruleset's `creature`, which then exported nothing; the key follows the data's hierarchy, as the type filter does (P3) | #400 |

## v1.2.0

### Working process

| Decision | Why | Source |
|---|---|---|
| v1.2.0's unbuilt design is a version spec, `spec/v1.2.0/`, named by its tag: one file per area in build order, each area a build milestone. Area files take the track file shape and are checked by the same test and link check, which find any `spec/v<version>/` folder. | The v1.1.0 stage spec's shape, under the current version names; a folder per version needs no test change when the next one starts | #118 |
| v1.2.0 builds, in order: a production site from the latest release with a preview from `main`, tag removal and name-only search, the UI revision, characters, placeholder maps, encounters, and modules. | The preview comes first so the rest publishes there; the UI's shared components come before the new types' pages | #118, #374, #398, #402 |
| From #118, the second published ruleset becomes the Rulesets track (#403), the character sheet builder moves to v2.0.0 (#370), and the prebuilt search index is cut. #118 has nothing left earmarked, and later v1.2.0 work amends its spec. | A ruleset needs no version boundary; search becomes a name filter, which needs no search index | #118, #403 |
| Maps are generated SVG diagrams this version. They're diagrams, not art, so the Images track's rule against generated art covers art only. | Structure before the spatial schema, which waits on the `core` repo's map model | #374 |

### Production and preview

| Decision | Reason | Source |
|---|---|---|
| `SITE_BASE` sets the site base, defaulting to production's `/ttrpg-library/`; a build at any other base is a preview. One variable decides both, and the site's Vite config defines it for browser bundles, so the Open5e permalink follows it too. | P3: one source for the base and for whether a build is the preview | #413 |
| The preview notice links to the same path on production, and the page's script asks production for that page and points the link at production's Library when it isn't there. A build can't see the other site's pages, and the deploy combining them would have to rewrite the preview's HTML to know. Without scripts the link stays on the same path. | P1: a static check in the page, no deploy step that edits built pages | #413 |
| `npm run build:preview` builds the site at the preview's base through a Node script, by the same runner `build:originals` uses. `npm run a11y` and `snapshots` read the base from `SITE_BASE`, so they check a preview build when it's set as the site was built. | `AGENTS.md` "Rules": no shell syntax for setting a variable | #413 |
| No patch releases while a version is in development: once its work has merged to `main`, Spot Fixes ship with the next minor release. Patches aren't cut from a release branch, so branches and the lane check stay as they are. | Every tag is a point on `main`, and production follows the latest tag; the site isn't public yet, so a fix waiting for the release costs little | #412 |
| One Pages deploy publishes production from the latest `v*` tag at the site base and the preview from `main` under `next/`, rebuilding both on every push to `main`, pushed `v*` tag, and manual run. Each builds from its own checkout with its own Node, lockfile, and install, so a tag builds exactly as it was released. | GitHub Pages serves one site per repository; P7: merging publishes only to the preview, and tagging a release is the step that publishes to production | #414 |
| The deploy finds the latest tag by version order (`git tag --sort=-v:refname`), not by date, so a tag made later on an older line can't replace a newer release. | P2: a predictable rule over whatever was tagged last | #414 |

### Tags and search

| Decision | Why | Source |
|---|---|---|
| Tags are removed: the envelope schema rejects `tags` as an unknown key, and `library.json` records, the filter tree, detail pages, `defaultFilters`, `config/defaults.json`, the content-request form, and the `generate` and `revise` skills drop them. A script stripped them from every entry. P2's "Organization (tags) stays open" is retired, so P2 applies to every field. | P3: organization comes from typed fields and arrangements, not free-form tags; P11: a lean index | #402, #416 |
| An old `f.tags.*` URL parameter is ignored, as any filter on a path the Library doesn't have is. | Links keep working without a special case | #402, #416 |
| With the Tags node gone, the Ruleset node is the filter tree's only top-level node, in one list with no break line under it. | The break line divided the ruleset set from the Tags; with nothing below it, a line would close an empty section | #416 |
| A request sets custom entries' `source` or `author` only by naming them as fields (an inline request, or a free-form request's prose); the form's `source:` and `author:` tag lines go with its Tags field. | The tag lines were the form's only route to those fields, and adding form fields for them is outside the spec | #416 |
| The invalid fixtures `nested-tag` and `bad-tag-key` are replaced by one, `tags-key`, that fails with `tags: unknown key`. | One fixture per error, and a tag's shape is no longer an error of its own | #416 |
| Search is a name filter: a case- and accent-insensitive substring match on `name`, narrowing the results like any other filter, in the active sort. MiniSearch, relevance order, and `library.json`'s `search` text are removed, so a component's name no longer finds its parent. | P11: a lean index; a filter reads predictably, where fuzzy relevance surprised | #402, #417 |
| Accents fold by Unicode decomposition (NFD) with combining marks dropped, then lowercase, on both the name and the query; a blank or all-space query matches everything. | The plainest fold that makes "naive" find "Naïve", with no locale tables | #417 |
| `plainText` and the schema walk's `refAndTextValues`, which only built the search text, are removed with it. | No code without a caller | #417 |
| The Library's search placeholder reads "Name". | It names what search matches, now that it reads names only | #417 |

### Style guide

| Decision | Reason | Source |
|---|---|---|
| Page headings are sized by level (`h1` to `h6`, with `h5` and `h6` at body size); a component's headings are sized by component tokens, since `Heading.astro` sets their level from where the component nests. | P10: one token per role; a card or stat block reads the same at any depth | #402, #418 |
| A print entry maps the text roles to print sizes (`h5` and `h6` at the print body size) and declares again every component size token built on a text role, with the same role, since a custom property resolves where it's declared and the `:root` value would keep the screen size. A test checks each such token in `tokens/components.css` against the print entry. | Print keeps fixed point sizes; the role each token reads stays in one place, and the test catches drift | #457 |
| The spacing rhythm is four semantic aliases of the spacing scale, `--flow-line`, `--flow-text`, `--flow-block`, and `--flow-section`, which the shared flows read in place of raw `--space-*` steps. Values are unchanged. | P10: changing the rhythm is one token edit | #418 |
| Links in headings, any `nav` (the contents list too), and the site header underline only on hover and focus, through one `base.css` rule; running text, ref lists, and the footer keep underlines. | The spec's underline rule, applied by element so new headings and navs follow it; links among text keep a non-color cue (WCAG 1.4.1) | #402, #418 |
| A stat block's section headings, an embedded stat block's name among them, share one `statblock-heading` class styled in `StatBlock.astro` at `--statblock-heading-size`; a section nested in one adds `statblock-heading--nested`, read from a new `--statblock-subheading-size` (the `h5` role). Templates set the class, since only they know which headings are sections. | P10: one rule and one token per role, whatever a heading's level; the step below the section size is the next text role | #459 |
| The link to the current page keeps an underline at rest, at `--border-width-strong`, in the same `base.css` rule that hides other nav underlines; the nav no longer removes it. | WCAG 1.4.1: the current page isn't marked by color alone; one underline rule | #459 |
| The shared components live in `site/src/components/shared/`, each a Preact component, with `Disclosure.astro` and `Button.astro` rendering the same markup for Astro pages, which render no Preact; one test scans `site/src/` and fails on a hand-built `<details>`, `<summary>`, `aria-expanded`, `<button>`, checkbox, or card link outside that folder. | P3, P8: one source per pattern, enforced by a test | #402, #419 |
| The disclosure's chevron is the accordion's (a rotated corner, pointing right when closed and down when open), now on every disclosure: the filter tree, the Filters toggle, accordion sections, and the export report. | One look for one behavior; the accordion's was already left-placed and rotating | #402, #419 |
| Download is a menu button, a secondary button that opens a menu, not a disclosure: it keeps no chevron, and shares its focus and Escape behavior through `MenuButton`. | A menu of actions isn't a panel of content | #419 |
| Print is the primary button wherever it shows (export controls, rules pages, the print view); Download, Clear filters, and Clear selection are secondary; an icon button sits at the end of what it acts on. The filter tree's chevron-only toggles are icon-only disclosures. | The spec's fixed variants and placements; Print is each place's main action | #402, #419 |
| A checkbox is one of a list of independent choices, a chip one value of a small range shown as the value alone, and a toggle one setting of the view on or off by itself. The chip and the toggle are built and shown on `/styleguide/` ahead of a page that uses them; the chip is the control the spec's chip facets call for. | The spec's control rule, worded so the chip facets fit it | #402, #419 |
| The whole card opens its entry through a stretched title link (`CardLink`); the card root's `linked-card` class lifts its other controls above the link and draws the link's focus ring around the card. | The spec's click-target rule, without nesting controls inside a link | #402, #419 |

### Chip or text

| Decision | Reason | Source |
|---|---|---|
| A schema's `display` is an annotation Ajv ignores; the validator walks each schema file's subschemas for it and fails a value other than `chip`, or `chip` on a node whose `type`, `enum`, or `const` doesn't make it a string, number, boolean, or string array. A node that states no type fails too, and a property named `display` is a field, not the keyword. | P2; the spec's "anything else fails", decided from the schema alone | #420 |
| On a card, a chip field reads as a badge in the card's badge list, one per value, since a card's chip is read, not pressed; a chip boolean stays the badge it already is. In the filters, an enum chip facet's values are `Chip` buttons with their counts; a groups facet's nested values stay checkboxes. | The spec's "value alone, as a chip", with the shared controls kept for what's pressable | #420 |
| A range facet keeps its min and max inputs whatever its `display`: stored and URL values stay numbers (`f.stats.cr=0.125..2`), and the inputs read fractions and decimals. | The owner's choice: the data and URL form are separate from how the UI reads and takes values | #420 |
| A chip reads `<label>: <value>` ("Level: 3", "CR: 1/8", "Level: Cantrip"), and a format reads the value alone, so the label is written once, by the display, and never twice ("Level Level 3"). The PR summary's summary field reads the same way. An enum chip facet's filter values leave the label out, since their node shows it. `dnd-5e-2024` marks CR as a chip too. | The owner's choice to name the field on every chip in one standard form; a colon keeps a word value such as "Cantrip" reading with no exception | #420 |

### The Library

| Decision | Reason | Source |
|---|---|---|
| A card's source is a line of its own after the summary, in the UI font at the small size and muted, and above the Select control, not a badge. It shows in full, wrapping when it's longer than the line. An entry with no source has no line. | The spec moves the source to a smaller line at the bottom; the Select control stays last until the cart replaces it, so a control never sits between the card's text and its source | #421 |
| The filter tree keeps the Ruleset node and its groups until the spec says where the ruleset filter goes once the sections flatten, and how a checkbox that reads checked from the results behaves when clicked. | Both change the ruleset set and its links; the spec leaves them open (the v1.2.0 UI spec's "Open questions") | #421 |
| The cart control is the shared checkbox, "In cart", on each card where Select was and beside a detail page's export controls; the results' summary keeps a count, "N in cart", with an Empty cart button. | A checkbox already marks a card's independent on-or-off choice; checked reads as in the cart | #423 |
| The cart is kept in local storage under `ttrpg-library:cart` as a JSON list of keys, and pages and tabs follow it through a page event and the `storage` event. With storage blocked or holding something unreadable, the page's own copy is the cart. | The spec's persistence and blocked-storage rules; one helper for every reader (P3) | #423 |
| Entries the library no longer has drop out of the cart when the Library loads `library.json`; other pages don't load the index, so the header's count can include them until then. Print and Download skip keys the index doesn't have. | P11: only the Library loads the index | #423 |
| The header's cart count reads "Cart: N" after the top bar's links, as text, not a link or a live region. | There's no cart page to link to yet, and the count changes only by the reader's own action | #423 |
| The print cart (#423) is built before search and the set export move into the header (#422). | The header's Print and Download act on the cart on every page but the Library, so #422 depends on it | #423 |
| The header's search is a GET form to the Library (`?q=`), and on the Library it searches the gallery as the reader types, keeping the filters; the gallery's own search box is removed. | It works without JavaScript everywhere, and on the Library a submit would reset the filters | #422 |
| The header and the gallery are separate islands that talk through window events: the gallery publishes its query, records, and results, and the header asks it to search. | The header is in the layout, on every page; the gallery only on the Library | #422 |
| Off the Library, the header's Print and Download name the cart from its keys ("Print 3 in cart"), load `library.json` only when one runs, drop and prune what it no longer has, and are disabled while the cart is empty. | P11: a detail page doesn't load the whole index to show a count | #422 |
| A primitive's card is any primitive of a rules type that takes extensions and has a registry type: today the SRD's conditions and equipment. Weapon and mastery properties and glossary terms get none. | P4: the rules types with cards follow from data; they're the ones custom entries sit beside | #424 |
| A primitive's record has `source` `null`, `author` `"publisher"`, an empty `summary`, and `createdAt` `null`. Its card shows no summary or source line, and a date sort puts it last. | P3: a primitive stores no source, summary, or `meta`, and nothing is invented for it; the publisher author makes it official, so it shows on a fresh Library | #424 |
| A primitive with a card also has a raw copy (its rules file), an export bundle (the primitive with its ruleset), and a print fragment (its type's template), so Download and Print take it from the cart like an entry. | The cart's actions run on every key it holds; an action that couldn't load one would run on nothing | #424 |
| The Open5e export reports a weapon property's note as not carried, and writes a weapon's `is_martial` as a boolean, as Open5e's schema has it. | SRD weapons now export, and Lance's "unless mounted" has no Open5e field to go in; a translator never guesses a mapping | #424 |

### Entry pages

| Decision | Reason | Source |
|---|---|---|
| Each label's link list on a detail page is its own disclosure, the label as its toggle, and starts open; a rules page's links, already inside an accordion section, stay a plain list. | Collapsible without hiding anything a page showed before; a disclosure inside a section would nest two toggles | #425 |
| A ruleset marks its generic labels with `generic` in `RefLabels`, and a target under a specific label is dropped from the generic group on both sides ("References" too), on detail and rules pages alike; groups keep their first-seen order. | The spec's "Referenced by" rule applies the same way to its forward twin; one grouping helper serves every page (P3) | #425 |
| Provenance drops the source issues entirely, not only their links. | A bare "#134" names nothing a reader can use | #425 |
| The About page's link to `ATTRIBUTION.md` on GitHub stays, an exception to "no GitHub references but Contribute"; its "The source is on GitHub" link waits on the owner. | The full credits are licensing attribution; the owner confirmed the attribution link on #425's PR | #425 |
| Each ruleset has its own Library at `/<ruleset>/`, over its entries alone, so types and content never mix; the ruleset stays filter state (`f.ruleset`) but leaves the menu, and the Ruleset node is gone. The cart stays one across rulesets. | Owner's call on #421 | #421 |
| `/` redirects to the home ruleset's Library, the registry's first ruleset (`dnd-5e-2024`, the only one), and the top bar's Library link and the site name open it; to revisit when the library has more rulesets. | Owner's call on #421 | #421 |
| The filter tree has two sections, Sources and Types. Sources holds Official, a box for `f.author=publisher` with nothing under it, then Homebrew, a group (not a box) holding Source and Author over the other entries, with no official source or `"publisher"` in them. The set stays additive. | Owner's call on #421; the comment filters homebrew "by source or author", so Homebrew is a heading | #421 |
| Every filter checkbox reads checked when its filter holds its value, never from the results alone, so `f.ruleset` alone leaves Official unchecked though its entries show. | The owner's "all filter checkboxes have the same behavior"; with the ruleset off the menu, the case the results rule was for is gone | #421 |
| An old Library link's `f.ruleset` sends `/` to the first registered ruleset it names, keeping the query; a type gallery's redirect and a detail page's type link keep `f.ruleset`, so they show the whole ruleset as before. | P9: old links show what they showed | #421 |
| Header search opens the Library of the page's ruleset, on its Library, entries', and rules pages, and the home ruleset's elsewhere. | The reader searches where they are; elsewhere, the Library link's target | #421 |
| `npm run a11y` checks each ruleset's Library, and snapshots' home page is the first entry's ruleset's Library, rather than `/`. | `/` is a redirect page, which shows nothing to check | #421 |
| A rules page's sections keep their heading levels, a level below the page or the group they sit in, as plain sections; "lower-order subheading" is read as a subheading under the page's, not a smaller heading than the level gives. | Heading order stays as it was, and a heading's size already comes from its level | #426 |
| The structured summary is the "Contents" list in a grouped form, one component on page types and rules pages alike: on a rules page it is the contents list that stays, not a second list beside it. | Two lists of the same sections duplicate each other, the complaint that made rules pages text | #426 |
| In the summary, a section whose sections nest nothing reads as one line, its label then a run of links ("Level 1: Rage, Unarmored Defense"), for a class's levels and option lists and a rules page's groups alike; a level is a label that links nowhere, since no section holds a level. A subclass's features are grouped by level too. | One rule for every page's summary (P3); a level has no section of its own | #426 |
| "Becoming a <Class> …" is written out as "Becoming a <Class> as a Level 1 or Multiclass Character", naming the two subsections the ellipsis stood for, and its anchor follows the heading. | The design brief's heading "reads as cut off"; P5 lets the site's house style adapt the SRD's form | #426 |
| On screen a class page's stat block is as wide as its Features table needs, from its column up to the main column (a size container), with its other parts taking no width of their own; the detail page's column keeps its measure. | The Features table gets the room it needs while the detail page's width stays, as the spec keeps it | #426 |
| The Filters toggle's display rule outranks the shared `.disclosure` rule on specificity, nested under the menu, rather than by moving it to a later layer or loosening the shared rule with `:where()`. | The shared rule stays as it is for every other disclosure, and a page doesn't move into another layer for one property | #467 |

### Characters

| Decision | Reason | Source |
|---|---|---|
| `deriveLinked` takes a `LinkedLibrary`: the ruleset's entries and components, a lookup that resolves any ref to its entry, component, or primitive, and the rules data, made once per ruleset by the build. Classes resolve their features through it, as characters resolve every ref. | A character's refs name equipment primitives and need the equipment groups; one path for every derivation that reads other entries | #429 |
| Only an entry of a type that may list a component lists it; another type's ref object to a component is a link. A component that only other types reference is still an error, worded as before. | A character's options, and the class features and species traits that offer its picks, are refs to components it doesn't own | #429 |
| A feat's `source` is the background, the species, or a class with the class level; the species case is Human's Versatile origin feat, and the spec's feat check counts it. | Every SRD human takes one; the spec's sources missed it | #429 |
| `choices` are groups of picks, each under the entry that offers it; `options` is a flat list of class option refs, since each option sits in one list of its class. | Counts are checked per source, and the list an option is in is already in the data | #429 |
| An equipped item whose base item could be several pieces of equipment names the one it is in `base`. | Armor Class and attacks read the base equipment's stats, as with `item/armor-1-2-or-3` | #429 |
| The validator and the index derive a character's level, proficiency bonus, and point cost from its own stats; everything that reads another entry derives on the site, as a class's linked values do. | The level facet needs only the character's own stats | #429 |
| An attack adds the proficiency bonus, and weapon and armor training is derived as each class prints it, as text. | Class training is text, so proficiency can't be read from it; the lack-of-proficiency warning needs structured training | #429 |
| Half caster levels round up when added to the Multiclass Spellcaster level. | SRD 5.2's rule, and the same table position a single-class half caster reads | #429 |
| A character's facets are class (a ref facet through `stats.classes`, which reads each item's `class`), total level (a range), species, and background, and its card shows those four lines with the summary, in place of a composed "Fighter 3 / Wizard 2" line; the profile's subtitle gives each class's level and subclass. | A card shows facets, and a card-only composed line would be a second card mechanism for one type; a facet path through an array of objects serves any type with a list of refs | #429, #431 |
| An equipped item's `variant` picks its modifiers' `byVariant` value, keyed as the item names its variants (`rarityVariants`' "+1", or the Belt of Giant Strength's giant types); with no variant, or another, the modifier gives nothing. | The value has to come from the build, and a missing one shouldn't guess a bonus | #476 |
| Items have their own modifier vocabulary, `ItemModifier`: `ac-bonus`, `save-bonus`, `check-bonus`, `ability-set`, `attack-bonus`, and `damage-bonus`, with a number or `byVariant`, and an attack or damage bonus with no `weapon` is the weapon item's own. | The issue's item kinds; an item's numbers are flat, and a magic weapon's bonus is its own | #476 |
| `check-bonus` reaches every skill, Passive Perception, and Initiative, but not saving throws, which items give with `save-bonus`; `ability-set` applies after every other increase. | In SRD 5.2 Initiative is a Dexterity check, unlike Jack of All Trades' skill checks; the Stone of Good Luck names checks and saves apart | #476 |
| The migration covers the issue's entries plus the docs' examples that the library holds (Martial Arts, Primal Champion, Slippery Mind, Aura of Protection, Alert, Ability Score Improvement), and the rule in [Modifiers](rulesets.md#modifiers) is that an entry with an always-on effect the vocabulary models carries `modifiers`. | The docs' examples should be real entries, and a rule keeps new entries consistent | #476 |
| Modifiers keep the spec's field forms (`while` keys, `byLevel`, `speed-mode`); Jack of All Trades' `skill-floor` doesn't reach Initiative; the library's entries and the item side (`byVariant`, attunement, `check-bonus`, `ability-set`) are #476's migration, after the pilot. | The owner took the recommendation on #429; the SRD's Jack of All Trades names only checks that use a skill | #429 |
| A modifier's `byLevel` reads the level of the feature's class (its subclass's class for a subclass feature, the granting class for a class feat); a species trait's, or a background or species feat's, reads the total level. | Those have no class of their own | #429 |
| An Ability Score Improvement's `total` and `max` cap the increases the character places with the feat; no increase lowers a score already above a `max`. | The feat's increases are the character's choice, and its maximum is the feat's | #429 |
| `one-handed-melee` is a melee weapon without Two-Handed, wielded as the only weapon; a Versatile weapon's two-handed damage doesn't take it. `damage-die` keeps the larger die by average roll. | Dueling's wording; a die is larger when it rolls more on average | #429 |
| A character's `equipped` takes any item that can be equipped or attuned to under the rules, not only armor, shields, and weapons, with an `attuned` flag on items that require attunement and the three-item attunement limit as a check. | Owner's call: the site's representation of the rules should be, within reason, complete | #476 |
| Character checks are built from the data the entries hold: point buy, class levels, the background's increases, score maximums, multiclass prerequisites (each class's `primaryAbility` at 13, read from the derived final scores), subclasses, feat sources, levels, and repeats, the starting class's skills and the background's tool, repeated skills and Expertise, option lists, spells, and attunement. Which feature grants a feat or a pick, its count, option counts, training, and feat ability prerequisites are text, so those checks wait for `grants` ([Grants](rulesets.md#grants)), declared on entries as `modifiers` are. | P2 and P3: a count or prerequisite read from prose or a feature's name would be a second, fragile source; data on the entry is one | #430 |
| "No final score above 20" is checked on placed increases (the background's and each feat's, up to the feat's `max`), since Primal Champion and magic items raise scores past 20 by rule. | The cap is the increases', not the score's | #430 |
| A character's `spells` are its classes' cantrips and prepared spells: each is matched to a casting class whose list has it (the spell's `classes` or the class's `spells`, homebrew included, since a character is custom) at a level that class's own slots cast, within its counts; spells a feat or subclass list gives come with grants. Counts are upper bounds. | A multiclass character prepares each class's spells by that class's level (SRD 5.2 "Character Creation") | #430 |
| A character has no `adjust`, so the spec's `adjust` warning is dropped. | Every value is a modeled effect or stays text (#476) | #430 |
| The profile's derived spell list comes from `deriveLinked`, grouped by each spell's level, cantrips first, in the build's order within a level. | Grouping reads the spells' entries, and templates compute nothing | #431 |
| The profile shows every skill, not only the proficient ones as a stat block does, with "(Proficient)" or "(Expertise)" after the bonus; saving throws stay in the ability table. | A preset is copied onto a sheet, which needs every bonus, and a feature such as Jack of All Trades changes unproficient ones | #431 |
| The profile's description shows in print and PNG capture, last; on screen the detail page's lore shows it, as for every type. | The spec lists the description in the profile, and print carries no lore otherwise; on screen it would show twice | #431 |
| A later class's training on the profile is its "As a Multiclass Character" text as printed, under "As a Multiclass <Class>", until `training` is structured (#481). | Training is text today, so the profile shows it as written | #431 |
| A class's grants are `grants.start` and `grants.multiclass`, and its training `training.start` and `training.multiclass`, beside the printed `multiclass` text, which keeps its name. `start` grants hold the starting class's tool picks (the Bard's and Monk's), which the spec's `multiclass` grants didn't cover. | The printed text already holds the name `multiclass`; one shape for both class positions | #481 |
| The two languages every character picks beside Common are picked under the background, which gives them as `languages` 2. | SRD 5.2 "Character Creation" makes them part of the origin (a background, a species, and two languages) and ties them to neither; the background is the origin's one entry with picks of its own, and a species gives its own through its traits | #481 |
| Every source's picks are counted exactly, as the spec's options and choices are: a source that gives nothing of a kind (the species, a subclass, a later class with no `multiclass` grants) takes no picks of it. Feat grants are filled exactly too. A feat's `spells` picks are at most its counts, as a class's spells are, and an always-prepared list's spells may be listed, outside any count, or left off. | P2: a build that leaves a grant unfilled isn't a finished one; spells were already upper bounds (#430) | #481 |
| Skilled's "any combination of three skills or tools" is a `skills` grant with `withTools`, which counts skill and tool picks together. | The spec's vocabulary had no way to express a shared count | #481 |
| A `spells` grant's picks come from the class list the feat's `note` names, its slug as a class id ("Cleric" is `class/cleric`), one of the grant's `from`. | The note is already the choice the feat is taken with | #481 |
| A feat's `requires` and the training warning read the derived final scores and equipped gear, as the multiclass prerequisite does. The training warning waits until every one of the character's classes has `training`, and only class training is modeled; a feature that grants training (Divine Order's Protector) stays text, so the warning can be accepted. | A character is its current state; a missing field is unknown, not untrained | #481 |
| The pilot gives grants only to the entries the fixtures use, from `tests/fixtures/grants.json`; the library's entries get them in #488, which also settles Ability Score Improvement's and Epic Boon's categories ("or another feat of your choice for which you qualify"). The overlay uses `origin` and `general` for Ability Score Improvement. | Build first, migrate second, as with modifiers (#429, #476) | #481 |
| Ability Score Improvement allows `origin` and `general` feats, and Epic Boon `epic-boon`, `origin`, and `general`: "another feat of your choice for which you qualify". Neither allows a `fighting-style` feat, whose prerequisite (Fighting Style Feature) isn't data. | P2: only legal builds validate, so a prerequisite that can't be checked rejects rather than admits; the Fighting Style features still give one | #488 |
| A class's `training` is required, with `multiclass` only where its "As a Multiclass Character" text gives training; a tool the class gives outright (Druid's Herbalism Kit, Rogue's Thieves' Tools) is no grant, and a "choose one type of" tool is a `tools` grant from those categories (the Monk's). Single always-prepared spells (Favored Enemy, Paladin's Smite, Druidic) are `spells` grants keyed at the feature's level, like a subclass list. | Every SRD class prints its training, so a missing one is a mistake; grants are what a build picks or has outside its counts | #488 |
| `generate` routes each type to one procedure through a table in the skill that names every registered type, and a type in no row can't be generated. Every type but `character` keeps the entry procedure, with its SRD and import variants. | P2: an unrouted type fails closed instead of falling through to a procedure written for another; a test holds the table to the registry | #432 |
| A character preset creates no dependency: every ref names an entry already in the library, and a brief needing one it lacks gets a question. An SRD request for a character is asked about, since the SRD prints none. | A preset is a legal build of reviewed entries, so its review is the build alone; a build that can't validate isn't attempted | #432 |
| The version spec's characters area stays after the umbrella is built, holding only its validation design and cases; the last task to build from it deletes it. Milestone 4's `milestone` label and accessibility review go with its last task, the QA/QC review (#483), not with #432. | AGENTS.md: a task deletes the part it builds, and an open question stops only its part; #490 and #483 were added after #432 named itself the milestone's last | #432 |
| An alternative to a feature's feat is an `or` option on its `feat` grant, and a choice-dependent benefit a `choice` grant of named options, each with `grants` and `modifiers`; the build names the option taken as `option` in a `choices` group under the entry. A feat grant gives its feat unless the `or` is named; a choice needs an option. A choice is given once, at its feature's first level. | One shape for every "choose one" in the SRD (alternatives, lineages, legacies, lands), recorded with the picks it governs; a choice that forgets its option fails rather than passing silently (P2) | #490 |
| Chosen always-prepared spells are `spells` grant picks on the feature: `count` (a cantrip or a level its class's slots cast), `levels` by spell level, and `pickByLevel` by class level; a feature's or trait's picks come from any list in `from`, by default its class's. Magical Secrets is a `spell-lists` grant widening its class's prepared spells, not its cantrips. High Elf's cantrip is a Wizard cantrip pick, not Prestidigitation, since the elf can replace it. | A build is its current state, so a pick models what may be swapped; Mystic Arcanum's spell level changes with the class level, which `levels` can't say | #490 |
| A proficiency or language an entry gives outright is a modifier (`skill-proficiency`, `tool-proficiency`, `language`), not a grant, and counts toward the no-skill-twice check. A lineage's spellcasting ability, Darkvision, and Resistance stay text. | Grants are picks; an outright proficiency changes the derived proficiencies, which is what modifiers declare | #490 |
| The profile keeps each later class's printed "As a Multiclass Character" text now that `training` is structured, and its Saving Throws line lists every source's saves, a modifier's included. | The printed text says what the class gives beyond training (its Hit Point Die and level 1 features); the saves line is the derived proficiencies, which a modifier changes | #483 |
| A built area's file leaves the version spec, and the areas that depended on it drop it from `depends`, as `encounters.md` drops `characters`. | `depends` resolves within the folder, and a built area's design is in `docs/` | #483 |

### Maps

| Decision | Reason | Source |
|---|---|---|
| A map's diagram checks are ruleset-independent, in the validator, and run for every entry of type `map` once its stats pass; its `zones` and `within` checks are the ruleset's. Diagram issues are reported on the map's entry file, naming the diagram's path. | A ruleset module reads no files, and maps become ruleset-neutral data with the spatial schema; the entry is what an author fixes | #433 |
| The validator reads a diagram as a strict XML subset: elements with quoted attributes, text, comments, an `<?xml …?>` declaration, and the predefined entities. A doctype, CDATA, processing instruction, or anything else unreadable fails. | P2: what the reader can't read can't be checked, so it can't reach the page | #433 |
| The allowed elements are `<svg>`, `<g>`, `<title>`, `<rect>`, `<circle>`, `<ellipse>`, `<line>`, `<polyline>`, `<polygon>`, `<path>`, `<text>`, and `<tspan>`; the inline color attributes rejected are `fill`, `stroke`, `color`, `stop-color`, `flood-color`, and `lighting-color`, with `style`. No id is on two elements. | The spec's "shapes, paths, text, groups, and `<title>`" made exact; `<tspan>` is part of text, and `<style>` and `<use>` would let a diagram restyle or reach past its own elements | #433 |
| A map's `within` is a ref object that adds a `zone` (`MapZoneRef`), so `zone` is a ref key: the parent resolves and back-links through the ref check, and its zone resolves by the ref check too. | One ref form for every link, which zone refs from other entries reuse | #433, #434 |
| `checkLinks` receives the entry's own key. | A cycle check walks parents until it reaches the entry again; without its key, every map below a cycle would be flagged | #433 |
| A map has at least one zone, and its zone ids are unique (error). | Zones are what other entries point into; a duplicate id would make an anchor ambiguous | #433 |
| `map` is registered in `dnd-5e-2024` with a guideline and a "Maps" procedure in `generate`, and the request form offers it. | Every registered type has a guideline and a procedure | #433, #436 |
| A zone a ref names is checked by the ruleset-independent ref check, for ref objects and tokens alike, not by the map's `within` check; it fails as `ref "map/<id>#<zone-id>" does not resolve`, as does a zone named on a target with no zones. | The spec has a missing zone fail like a missing ref; one check keeps one message for `within`, tokens, and later encounter refs | #434 |
| A ref object names a zone only in a field that takes a `MapZoneRef`; the shared `Ref` doesn't take `zone`. | No `RefOrText` field takes a map today; a type that points into a map, such as an encounter's `setIn`, declares its own map ref field with a `zone`, as `within` does | #434 |
| A zone is keyed `map/<id>#<zone-id>`, the token's own form, for its name ("Map › Zone") and its anchor (`#zone-<id>`); a link carries its `zone` beside the map's key, so a map's links and back-links stay keyed by the map. | Keeps every existing lookup by `<type>/<id>` working, and gives a zone's name and path one key on the site and in export bundles | #434 |
| A forward link to a zone reads "Map › Zone" in Links; a map's back-links keep their labels, and `zoneRefs` groups them by zone for the map page (#435). | The map page's zone list is where "what's in each zone" shows; Links stays one list per relation | #434 |
| A zone's anchor, `#zone-<id>`, is its entry in the map page's zone list, and its shape in the diagram is a link to it: the page replaces the diagram's `zone-<id>` ids with `data-zone`. A link highlights both, the entry by `:target` and the shape by a small script. | The spec made each zone an anchor and asked a link to land on it and highlight it, but a zone is both a shape and an entry and an id can be on only one; the entry holds the zone's name, note, and contents, which is what a link to it is for | #435 |
| `scale` is the map's one facet, a default filter, and its card field. | The spec's card shows the scale and its Library has no facets, but a card field is a facet in the registry; one enum facet read off a stored field needs no new mechanism, and other facets wait for maps to exist | #435 |
| A map's card shows its diagram inline, from a `diagram` field on its `library.json` record that holds the checked SVG without its title, ids, or comments, rather than an `<img>` of the file. | The diagram carries no colors (P6), and the site's CSS reaches an inline SVG but not one loaded as an image; inline needs no generated file | #435 |
| On a map's page, a back-link into a zone is listed under that zone and not again under Links, which keep the parent ("Within") and back-links to the map as a whole; child maps are listed under the zone they detail. | One place per link; the spec groups back-references by zone, and every child map details a zone | #435 |
| The site checks a diagram again before it renders it, on the page and in the index, and fails the build on one that doesn't pass. | P2: the diagram is checked, not trusted, wherever it reaches a page | #435 |
| A card's thumbnail hides the diagram's labels; on the page, a `label` is centered on its `x`, with its baseline at its `y`. | A label is unreadable at card size, and the card names the map; centering lets `generate` place a label by its zone's center, as the fixtures do | #435 |
| A map page shows its description in print and capture only, as the character profile does, and only the screen copy carries zone anchors. | The detail page shows the description as lore, and the capture's copy sits on the same page as the screen's | #435 |
| `generate`'s map procedure writes a child map's parent from the library or from the same request, parents first, and asks when a brief needs a parent neither has; the guideline's "must be in the library" says so too. | A brief for a town and a building in it is one request; the ref check resolves either, and a map's only dependency is its parent | #436 |
| The procedure fixes the diagram's form beyond the checks: an `xmlns` and whole-number `viewBox` 300 to 800 wide, a `<title>` with the map's name, a `wall` outline, one `zone` element per zone holding its shape and centered `label`, and `door` lines where zones connect. | The checks say what fails, not what a good placeholder looks like; one form keeps diagrams consistent and labels legible at the site's 11-unit label size | #436 |
| A content PR's Self-review "Scope" covers a map's diagram under `assets/images/`, and a failed batch deletes its diagrams with its entries. | The diagram is part of the map entry, and the content lane already allows the path | #436 |
| #436 deletes the v1.2.0 maps spec, its last unbuilt part, as the issue asks; the milestone label, `npm run a11y`, and the accessibility review go to the QA/QC review (#484), the milestone's last task. | #436 predates #484, which was added after it as the milestone's last task and closes the milestone | #436 |

### Encounters

| Decision | Reason | Source |
|---|---|---|
| The kit's parts are `Part…` definitions in the ruleset's `common.schema.json`, and an arrangement type's schema picks its subset by `part` with an `if`/`then` per kind. | Every file in `schemas/` but `common` is a type, so a separate kit schema would register a type; `if`/`then` reports the failing part's own errors, where `oneOf` reports every branch | #437 |
| A spawn table's and loot's rows are an object keyed by `low`, `moderate`, and `high`, so each difficulty appears at most once by the schema; the page reads them in that order. | The spec's "keyed by difficulty, each at most once" is an object's keys; a list would need its own uniqueness check | #437 |
| A spawn table's `roll` is one die (`1d4` to `1d100`), and each row's `range` is `{ min, max }` on it; with a `roll` every row has a range and the ranges cover each face once, without one no row has a range (errors). | The spec's "a range on a die" made exact: a roll whose faces pick no row, or two, can't be run | #437 |
| A roster line's `count` is required, 1 or more; a spawn table line's may be dice with an optional modifier (`1d6+2`), whose lowest roll is at least 1 (error). Roster and spawn lines take only creature refs, never text. | XP is derived from every line's creature and count, so a line needs both, and a count that can roll 0 isn't a line | #437 |
| A structured sequence's stage is `name`, `loop`, and `transition`, which the last stage may leave out; `example` excludes `trigger`, `stages`, and `victory`. | The spec's turn loop and transition to the next; the last stage's next is victory | #437 |
| A `table` part is a `title` and `text` holding one pipe table and nothing else (error). | The spec's "a titled pipe table"; the part's title is a field, so the table carries no bold title line of its own | #437 |
| Loot's coins are `dice`, an optional `times` (2 or more), and a `unit` (`cp` to `pp`); its items are item or equipment refs, each with an optional `count` of 2 or more; a row has coins, items, or both. | The spec's "4d6 × 10 GP" as data; mundane loot is equipment, magic loot items | #437 |
| A `map` part holds its ref as `map` (`{ ref, zone?, show? }`), and `setIn` is a `MapRef`, a map with an optional zone. | A ref object takes only ref keys, so the part's `part` key can't sit beside them | #437 |
| `show` is a ref key, as `count` and `zone` are; its default, `link`, is written by leaving it out. | The spec's "each ref says how it shows"; the ref check reads a ref object by its keys | #437 |
| Every ref in an encounter's parts, a ref object or a token in a part's text, is labeled "Includes", with the back-reference "Appears in"; `setIn` is "Set in", with "Set here" on the map. | The spec labels inventory refs "Appears in" apart from rules refs; `setIn` names where, not what's included, and "Set here" reads under a map's zone | #437 |
| `encounter` is registered in `dnd-5e-2024` with a guideline and an "Encounters" procedure in `generate`, and the request form offers it; encounters come only by request. | Every registered type has a guideline and a procedure | #437, #442 |
| An encounter's XP is a linked derivation (`deriveLinked`), reading each creature's XP from its own derivation (a CR 0 creature that deals damage is 10 XP); its in-lair XP isn't used. | A creature's XP is derived in one place; a roster has no input saying a fight is in a lair, so it takes the creature's own XP | #438 |
| The derived side is `multiplier`, `xp` (`{ min, max }`, equal for a roster), and for a spawn table `rows`, each `{ min, average, max }`; `xp` spans the rows. Values aren't rounded. | The span is what the Library's range facet reads (#441), and the rows what the calculator shows (#439); rounding is display, not rules | #438 |
| `environment` requires both `multiplier` (above 0) and `note`; a multiplier of 1 is a check error with a readable message, and any other a warning. | The spec asks for a note saying why and treats any E as `adjust` is treated; a schema `not` reads poorly | #438 |
| `partyBudget`, `difficultyOf`, and `DIFFICULTIES` live in `difficulty.ts`, which imports only types, with the budgets in `tables.json`'s `xpBudgetPerCharacter`; Beyond High is `beyond-high`. The page passes the calculator the budget table and the difficulties' names as props. | One place per rule, shared by the checks and the calculator, and the island's bundle carries neither `tables.json` nor the checks' markdown lexer | #438, #439 |
| An encounter's Difficulty section follows its template, passed in the detail page's default slot. It always shows XP and E; the calculator renders nothing until it hydrates. | The spec's "without JavaScript, XP and E"; a calculator that can't run shouldn't show a party it can't change, as the header's set export doesn't | #439 |
| The party keeps at least one character; a level is a select of 1–20; Add character copies the last character's level; focus moves to the new or the next character's level after an add or a remove. A stored value that isn't a level is dropped, and an empty or unreadable party reads as the default. | A party of none has no budget to compare; a select bounds the level, and parties are usually one level | #439 |
| XP shows whole, rounded, with thousands separators, and is compared unrounded. Difficulties show by a `difficulty` vocabulary, `beyond-high` as "Beyond High". A spawn table's result is a table, a row per difficulty, with what its minimum, average, and maximum each read. | Rounding is display, not rules (#438); a vocabulary keeps the names in the phrase book | #439 |
| An arrangement's page is its type's template, `encounter-page`, rendering each part by a shared component in `site/src/components/kit/`; the setting (`setIn`) stays a "Set in" link. | The spec's "each part renders in order by its shared component"; a template keeps print and capture the same component as the screen | #440 |
| Every ref keeps its line (count and name); `thumbnail` adds the small form before the line, and `card` embeds the target's type template after its part, once per target. | A roster or loot line's count has to show whatever the `show`; a card mid-list or repeated across spawn rows would break the list. The type template is the target's card on this site, and what a DM runs from | #440 |
| A `thumbnail` of a map with a zone marks the zone's shape; a `card` of one embeds the whole map's card; a thumbnail of an entry without art shows only its line. | The spec's "the map, or its zone": the card's zone list holds the zone, and a thumbnail is too small for one | #440 |
| The parts' headings are Description, Running the Encounter, Creatures, Sequence, Loot, and Map; a `prose` part uses its title, and a `table` its title as its caption. Loot coins read "4d6 × 10 GP"; a spawn table is a table with the roll's die, Difficulty, and Creatures columns. | Composed text goes through the phrase book (`kit.` sentences, a `coin` vocabulary); the spec named only the loot form | #440 |
| An arrangement is loaded with the entries its parts show as cards or thumbnails (`shown`), found by the ref objects in `stats.parts` with that `show`. | A template receives what it renders and never reads the library itself; the detail page, print, and capture all pass it | #440 |
| In print and capture, an encounter's links read as names, by style; its description prints after the parts, as a map's does. | The spec's "links print as names"; the markup stays one component in every mode | #440 |
| A span is a range facet's value stored as `{ min, max }`, told apart by its shape rather than a registry flag; a number reads as a span of itself, so one facet may hold both. It matches a range filter it overlaps, sorts by its minimum, widens the filter's bounds, and reads "min–max" (one number when equal), each bound by the facet's `format`. | The spec's "a span is stored as a minimum and a maximum" for any type; encounters share `derived.xp` with creatures, whose XP is a number | #441 |
| An encounter's XP facet is `derived.xp`, the path a creature's XP uses, so one XP filter and sort cover both; its creature type facet is a new derived value, `derived.creatureTypes`, read by the `creatureType` vocabulary. | Reading a creature's type needs the creature's entry, so it's a linked derivation, as XP is; a shared XP path is the gallery's rule for a shared path | #441 |
| An encounter's `defaultFilters` are its XP and creature type facets, so they start open when the Library opens with encounters checked. | Every other type with facets opens them, as a creature opens CR and creature type; the pilot's empty list predated the facets | #485 |
| The index lifts facets from the derived values `deriveLinked` adds too, building each ruleset's linked library once, as the site does; the export bundle keeps the entry's own derived values. | The spec's XP facet is f(Roster) × E, a linked value the index didn't see; changing what an exporter receives is out of this issue's scope | #441 |
| Starships & Galaxies' celestial bodies derive `damage`, the span of their hazards' damage, as the fixture ruleset's span facet. | The issue asks for a fixture ruleset using a span; a body's hazards give a natural one, with bodies that have none | #441 |
| `generate`'s encounter procedure designs for the brief's party, or four characters at the level it implies, or at level 1 (the calculator's default), and aims a roster at the difficulty asked for (Moderate if none), a spawn table at low, moderate, and high rows if none are named. | The guideline asks rows to read as their names, which needs a party; the calculator's default is the party a reader first sees | #442 |
| A creature, item, or equipment an encounter needs is written by the Entries procedure, and a map by the Maps procedure, in the same request and before the encounter; a character it names must already be in the library, as a preset creates no dependency, and the run asks otherwise. | The guideline's "in the library or written by the same request"; character presets come only by their own request | #442 |
| An encounter's Entries-table summary field holds the party it was designed for and the difficulty each roster or row reads; its E is under Warnings with the validator's warning. | The type has no `summaryField`, and the job summary shows no encounter XP, so this keeps review free of arithmetic | #442 |
| #442 deletes the v1.2.0 encounters spec, whose last unbuilt part it builds, and `modules.md` drops it from `depends`; the milestone label, `npm run a11y`, and the accessibility review go to the QA/QC review (#485), the milestone's last task. | Modules cites only `docs/`, so nothing in the file is left for it (#483); #485 was added after #442 as the milestone's last task | #442 |
| `module` is registered in `dnd-5e-2024` with a guideline, a "Modules" procedure in `generate`, and the `module-page` template, and the request form offers it; modules come only by request. `stats` requires `parts`, `length`, and `levels`, each level 1–20, `min` at most `max`. | Every registered type has a guideline and a procedure; the spec lists all three fields and says levels are authored | #443, #444, #445 |
| A `hook` holds `text` and optional `refs`, ref objects to any library entry with `note` and `show`; no other module part carries entry refs. | The spec's hook is "text, with refs", and its nested case shows pregenerated characters as cards and a contact as a link, which no other module part could hold; the shared `prose` part stays as encounters use it | #443 |
| An `arrangement` part holds `arrangement`, one `encounter/<id>` or `module/<id>` ref with an optional `show`, shaped as a `map` part's `map` is. | One ref per part keeps story order the parts' order, as the spec asks | #443 |
| A contained arrangement is "Contains" on the module and "Part of" on the contained entry; a module's other refs are "Includes" and "Appears in", as an encounter's are. | The spec names "Part of"; "Contains" is its forward pair, from "a module contains encounters and other modules" | #443 |
| A module containing itself is an error on each `arrangement` part that leads back to it, naming the chain, as a map within itself is; a cycle that doesn't pass through a module is reported by the modules in it. | Each module in a cycle gets an error it can fix where it sits | #443 |
| The table part's one-table check is shared by every arrangement type (`checkTableParts`). | One place per rule, since `table` is a shared part | #443 |
| A module's page is a type template, `module-page`: its name and summary, its Length, Levels, Encounters, and Maps lines, then on screen the structured summary, then its kit parts. A `hook` part is its text, then each ref's line with its note in parentheses, then its cards; an `arrangement` part is headed by its contained entry's name linked, or embeds its card with the name at the part's heading level. A DM guide reads "Running the Module". | The encounter page's kit components, extended with the module's two parts; a card replaces the heading so the name isn't printed twice, and the note follows the house `withNote` form | #444 |
| The summary lists every part with a label (its heading, a table's title, an arrangement's name), anchored at `section-<slug>`, numbered after a repeated label; under a contained module it lists that module's arrangements, through its own, each linked to its page (`TocItem.href`). Print, capture, and a module embedded as a card show no summary and carry no anchors. | The spec's "parts in order, with each contained arrangement listed under it"; links to anchors that aren't there would be dead, as the accordion pages' summary already leaves print | #444 |
| A module derives `contents` (its contained arrangements in story order, each contained module with its own) and the counts `encounters` and `maps` in the ruleset's `deriveLinked`. Each counts distinct entries through nested modules; a map counts when a `map` part shows it, the module's own or a contained arrangement's, not through `setIn`. | A value read from other entries is the ruleset's (P3), and the template never reads the library; a map part is what a module "contains", while `setIn` is a link | #444 |
| A module's card shows its length and levels through a new facet key, `"cardOnly": true`: lifted into the record for its card, but offered as no filter or sort. | The spec wants them on the card and no facets yet, while a card field had to be a facet; a card-only facet keeps one path for card values without deciding module filters early | #444 |
| `generate`'s module procedure writes a module's new entries in one order, each by its own procedure: content entries, characters, maps (parents first), encounters, then contained modules, innermost first, and the module last. An entry the request wrote earlier counts as in the library for the ones after it, so an encounter may name a character the same module request wrote. | The spec's "each by its own procedure"; the order follows what each type can name, and the characters procedure's "no dependencies" still holds for the character's own refs, while the encounter procedure's "in the library" rule is met by the batch's validated library | #445 |
| A module's `levels` are the brief's span, or the level it implies, or level 1; each encounter is designed for the brief's party, or four characters at the level the party is at when it plays: `levels.min` for a one-shot or delve, rising through the span for a longer module. A contained module's `levels` fall within its container's. | The guideline asks encounters to read as intended within `levels`, and the encounter procedure's default party is four characters at level 1 | #445 |
| A brief whose module needs a rule addition the library lacks (a condition, a variant rule, a type) is asked about, suggesting a sourcebook request; a cycle error is fixed by removing the `arrangement` part that leads back. | The spec's "never adds rule additions"; the container lists what it contains, so the part leading back is the wrong one | #445 |
| A module's Entries-table summary field is its length and levels ("delve, levels 2–3"); each entry its request adds has its own row by its own procedure's rule, and the commit counts every new entry as a mixed-type batch. | The type has no `summaryField`, and length and levels are its card's fields | #445 |
| #445 deletes the v1.2.0 modules spec, whose last unbuilt part, Generation, it builds; its "Content a module introduces" was already in [Modules](rulesets.md#modules) and the module guideline, and its out-of-scope items stay #374's open questions and #370. The module guideline gains a "what a good module looks like" passage under "Prose style". | The guideline sections are fixed by test, and the issue asks for a guideline saying what a good module looks like | #445 |

### Close-out

| Decision | Why | Source |
|---|---|---|
| At close-out, `spec/v1.2.0/` is removed, and nothing outside this record cites it. `AGENTS.md`, `docs/README.md`, and the feature request template describe a version spec as `spec/v<version>/` while one is open; `tests/stage-spec.test.ts` and the link check keep their support for any version folder. | The version is built when only its README is left; the next version's spec needs no test or tooling change | #446 |
| The Rulesets page redesign, `ui.md`'s last unbuilt part, moves to the Rulesets track (#403), and its design task (#427) becomes the track's sub-issue. | It needs the owner's own design process and no version boundary; the track is about rulesets and already ongoing, so the redesign stays in the dev queue rather than waiting for v2.0.0 | #427, #446 |
| `ui.md`'s open question on the About page's "The source is on GitHub" link (#425), and its "not yet discussed" UI items (a phone filter sheet, a way back to results, a compact list view, a two-column stat block, pin, compare, recently viewed, a dark palette, and a keyboard and screen-reader pass), go to v2.0.0's considerations (#370). | Each needs the owner and none fits a track; earmarking them keeps them from being lost with the folder | #370, #446 |

## After v1.2.0

Decisions made after the v1.2.0 release, in the development tracks.

### Integrations

| Decision | Why | Source |
|---|---|---|
| The Foundry translator covers creatures, spells, feats, equipment, and magic items, in dnd5e's 2024 model; conditions (status effects, not documents) and the types that need Foundry's Advancement model aren't covered. | Never guess a mapping; a background or species without its grants isn't usable in Foundry | #248 |
| A Foundry set exports as a zip of one document per entry; an entry exports as one document. Each `_id` is derived from `<type>/<id>`, and a `ttrpg-library` flag carries the id back on import. | Foundry's Import Data reads one document, not a list; an exported entry round-trips as itself, and IDs never change | #248 |
| Foundry export writes inputs and lets Foundry derive totals; prose tokens render as numbers. Links in text become plain names, except a condition, which becomes `&Reference[…]`. | P3: the ruleset and Foundry each derive their own; no table from library ids to dnd5e compendium ids exists, so a `@UUID` link would be a guess | #248 |
| A creature's Spellcasting spells embed as full spell Items, each the spell's own export, rather than name-only stubs. | P3: one spell mapper; a stub spell isn't castable in Foundry | #248 |
| Foundry's field-name fixtures are documents from dnd5e's own SRD 5.2 pack sources, converted to JSON; with no published schema, the schema test doesn't apply. | The done-when asks for a schema only where one exists; the packs are CC-BY-4.0 SRD content | #248 |
| The owner's open questions on #248, unanswered for ten days, were settled by the session following the dev queue, taking each recommendation in the draft on the issue, with full spell embedding in place of its name-only stubs. | The routine's prompt asks it to decide where the spec doesn't, and to record the choice; the owner can amend the track file | #248 |

### Fixes

| Decision | Why | Source |
|---|---|---|
| The Library's search heads its filter menu, level with Sort, and filters as the reader types; the header's search only opens the Library with the query on submit, and the header leaves it out on a Library. | The live search belongs to the Library's view, beside the filters it combines with; elsewhere a submit is the only action a search can take | #529 |
| On phones and tablets, the Library's search sits above the Filters button, outside the closed filter container. | Search stays one tap away, as it was in the header, without opening the menu | #529 |
| A character's derived languages start with Common, sourced to its background, and a pick of Common isn't listed again. | SRD 5.2 "Character Creation": every character knows Common plus two languages; the origin's two picks are already under the background, and a preset copied to a sheet shouldn't lose Common | #525 |
| PNG capture writes each diagram shape's computed colors and label font onto the clone before `html-to-image` runs, rather than changing the diagrams or the library. | `html-to-image` clones an `<svg>` whole and copies only its root's computed style, so the class rules that color a diagram never reach the image; the clone is thrown away after capture | #525 |
| Homebrew in Sources is a box for `f.author=homebrew`, which stands for every entry that is not official, and holds the Source and Author filters over them. `homebrew` is reserved: the validator fails an entry whose `author` is it, and it lists no author. This replaces the heading-only Homebrew. | The owner asked for a Homebrew checkbox that includes all homebrew content; one reserved value beside `"publisher"` needs no list of authors that could go stale | Owner request |
| A detail page shows the entry's source, author, and "Official" or "Homebrew" as neutral chips after the type chip. An author of `"publisher"` shows as the ruleset's publisher. | The card's source badge reads the same way, and where an entry comes from and whether it is official is what a reader of the page needs to know | #528 |

### Rulesets

| Decision | Why | Source |
|---|---|---|
| The Rulesets page is gone: each ruleset's Library lists its rules pages and Extensions page under a "Rules" subheading, directly below the filter menu, as a plain list of links in the menu's text style, always showing. The top bar drops Rulesets, and Library is marked current on rules pages. `/rulesets/` redirects to the home ruleset's Library. | The owner's design: rules sit beside the filters that navigate the Library, one place per ruleset; P9 keeps the old URL working | #427 |

## v1.3.0

### Working process

| Decision | Why | Source |
|---|---|---|
| v1.3.0 is a UX revision of the Library and the site's chrome, with its unbuilt design in `spec/v1.3.0/`. It builds, in order: one type at a time with a flat filter list per type, a one-row header with the cart menu and one Export button and a footer of two links, and a Library whose results scroll in their own container. | v1.2.0's release PR has merged, so new work takes the next minor version; the menu comes first, since the layout lays it out | #532 |
| v1.3.0 continues with a sourcebook redesign of the whole site, in `spec/v1.3.0/`, built in order: the site shell and landing page, the Collection, type lists, entry pages, and lookup at the table. A clickable prototype on the `spike/sourcebook-prototype` branch shows it. | The owner's direction: a polished, interactive sourcebook rather than an overstuffed wiki; the frame comes first, since every later area sits in it | Owner request |
| A UI/UX audit follows the `ui-review` skill: it scores each component 1–10 on each of five criteria from the built site at 390, 820, and 1440px, and files one `ui` issue per page type as a sub-issue of the open version's Spec Considerations issue. It builds nothing until the owner gives direction. | P12: the first audit's process (#540–#544) is kept in the repo, so a later session can repeat it with comparable scores; findings are design input for a version, so they sit with its considerations | Owner request |

### The Library menu

| Decision | Why | Source |
|---|---|---|
| The Library shows one type at a time, chosen from a Type dropdown that counts each type under the search and Sources. Below Sources, the type's own filters come from its registry `filters`, flat and all in view, each in a `chips`, `checkboxes`, `range`, `toggle`, or `combobox` control; the accordion tree and `defaultFilters` are gone, and the ruleset gains `defaultType` (`creature`). The draft table of filters per type is adopted as written. | A mixed list of types doesn't help a reader, and a nested tree takes several clicks to reach a filter; P4: a type's filters and their controls are registry data | #532, #535 |
| Homebrew's Source and Author filters sit indented under its checkbox, always open, with no disclosure. | The menu has no disclosure anywhere, so nothing starts closed; Sources stays as it was otherwise | #535 |
| A filter's label is its facet's, but for a creature's immunities, which read "Damage immunities" and "Condition immunities", since the flat menu has no Immunities node to name them. | The facet labels already read well alone; only the two nested ones lose their context | #535 |
| A range facet under `chips` (a spell's level) filters by its numbers as values, `f.stats.level=3,5`; a `min..max` value for it is ignored as malformed. A path two types share is read by the active type's filter alone, so a feat's level stays a range. | Chips are values, not bounds; only one type is active, so the shared path never needs both forms at once | #535 |
| "A type the Library has" is a type the Library's ruleset registers, so the URL's type is read before `library.json` loads. The Type dropdown lists the types with entries, and the active one even when it has none. A ruleset with no `defaultType` opens on its first type. A bare type id in a Library of several rulesets (the style guide) reads as the one in a ruleset the link's `f.ruleset` names, else the first. | The view is parsed once from the URL, before the records arrive; the fallback keeps fixture registries working without the key | #535 |
| The combobox is a text field with a native `<datalist>` of the values not yet chosen. A whole name typed or picked adds the value, and Enter adds the first value whose name starts with the text ("poi" for Poisoned). Chosen values show below as pressed chips, and pressing one removes it. | A native list needs no custom listbox to stay accessible; Enter makes the spec's "poi" case one keystroke | #535 |
| Clear filters keeps the active type. | It clears filters; the type is the view, chosen apart from them | #535 |

### Header, cart, and Export

| Decision | Why | Source |
|---|---|---|
| Every page's header is one row: "TTRPG Library", search off a Library, then the cart and one Export button, right-justified. The top bar and the About page are gone; the footer is two links, Attribution (the README's new Attribution section, which holds the About page's content) and GitHub, and `/about/` redirects there. Export acts on the cart alone on every page; detail pages keep only "In cart", rules pages have no export, and PNG becomes a cart format. | Controls in one place on every page; a reader always finds Export in the same place; P9 keeps `/about/` working | #532, #535 |
| Export lists the exporters that offer the set scope. The exporters keep their entry scope, which no control uses now, for a single entry's file names. | The cart is the one scope the site exports; removing the entry scope would only rename files | #535 |
| An exporter can declare `cardsOnly` (PNG): Export offers it while the cart holds a card entry, and skips a page type's entries before it runs, reporting each as "A page type has no image." The header learns the page types from the build. | P4: what a format can carry is the exporter's data, and the controls read it; the exporter runs in the browser, which has no ruleset module | #535 |
| PNG reads only the cart's keys and fetches each capture fragment itself; a fragment is marked `data-wide`, so the exporter needs no bundle. A primitive with a card has a capture fragment too, as it has a print fragment. | P11: an export fetches only what it captures; the cart can hold a primitive's card | #535 |
| A failed capture throws an `EntryError` naming the entry, and the status reads "PNG failed on Lich. Nothing downloaded." | The spec asks the status to say which entry | #535 |
| The PNG zip is written by a small store-only writer in `site/src/lib/zip.ts`, not a dependency. | PNGs are already compressed, so storing them is all a zip needs; one file of code beats a package | #535 |
| Every page carries the capture fragments' styles: `Base.astro` imports the capture source for its styles, as the print view imports its fragment. | Export can capture the cart from any page | #535 |
| The cart menu is a shared `PopoverButton`. A removed entry stays listed, struck through, its control reading "Removed" with `aria-disabled` so focus stays on it; Clear marks every entry removed; both apply when the menu closes. Close and Escape return focus to the cart; moving focus out closes it without moving focus. An empty cart's menu says so. | The spec's removal on close; a disabled button would drop focus and close the menu; the repo builds interaction patterns only through the shared components | #535 |
| Off a Library, the header loads `library.json` once, when the cart menu or Export first needs the cart's entries. | P11: a page that never opens the cart loads nothing more | #535 |
| Export's status and report sit below it in the header, in the page's flow, so a long message grows the header rather than covering the page. | Nothing the reader is looking at is hidden by a message | #535 |
| The print view carries its own copy of the full SRD statement after the last entry, since the footer no longer holds it; the site footer doesn't print. | Printed pages keep their statement (docs/licensing.md#srd-attribution) | #535 |
| `/about/`'s script goes to the README section without the reader's query or fragment. | They mean nothing on GitHub, and a second fragment would break the link | #535 |
| The underline rule's `aria-current` style is removed with the top bar, which was its only user; the site name isn't marked current. | No link marks the current page now | #535 |
| Page titles keep "· TTRPG Content Library"; only the header's site name reads "TTRPG Library". | The spec names the header alone; a title change would reach every bookmark and preview | #535 |

### Library layout

| Decision | Why | Source |
|---|---|---|
| On a Library, the page fills the viewport (`block-size: 100dvb`, `overflow: hidden` under `@media screen`) only once `.gallery` renders (`:has(.gallery)`), and `html:has(.gallery)` resets `scrollbar-gutter: auto`. The results list (`.gallery__grid`) scrolls in its own container with `scrollbar-gutter: stable`, under a fixed Sort and count head; other pages still scroll as a page. | Keeps the menu, header, and footer in reach while leaving the no-JS fallback list and print unclipped, with no dead viewport scrollbar gutter beside the results' own | #532, #535 |
| The Library page's `<h1>` is visually hidden (`.visually-hidden`). | Keeps one `h1` landmark and `h1 → h2` order for assistive technology while letting the desktop sidebar and results sit directly under the header row and keeping the phone and tablet bar to three unbroken rows | #535 |
| Below `64rem`, the header grid puts the site name and cart/Export on row 1 and (off a Library) search full width on row 2; on a Library, `.gallery__bar` continues the header surface for row 2 (Search) and row 3 (Type, Filters, Rules). Filters and Rules open one at a time as scrollable overlay panels in the results row (`grid-row: 2`), moving focus into the panel on open, returning focus to its button on close or Escape, and closing on a click or tap outside the menu. | Gives the phone and tablet bar its exact rows from one breakpoint in `tokens/components.css`, sizes overlay panels to the remaining results height without magic heights, and keeps keyboard focus predictable | #532, #535 |
| `DisclosureButton` accepts an optional `buttonRef` prop. | Lets the Filters and Rules panels return focus to their shared disclosure buttons without leaving `components/shared/` | #535 |
| Character, module, and encounter templates render ref tokens as plain names in `print` and `capture` modes (`plain: mode !== 'screen'` on `TextRefs`). | Paper and PNGs aren't interactive, and stacked 9.5pt links on `/print/` fail WCAG 2.2 AA target-size (2.5.8) | #535 |


### The sourcebook redesign

| Decision | Why | Source |
|---|---|---|
| `/<ruleset>/` becomes a landing page and each type gets a list page at `/<ruleset>/<type>/`; old Library links with `f.type` or `q` go to the type's list with the rest of their query. | Each chapter has its own stable URL (P9), and the landing page is the owner's design; old links keep working | #532, prototype review |
| A fresh list still shows official entries only. Reset filters on an entry outside the reader's filters returns them to that default and, if the entry is still outside, adds its source to Sources. | The owner's concern that a reader looking for official content not run into homebrew; Reset must never leave the reader stuck | #532, prototype review |
| The cart is the Collection to readers; code and the `ttrpg-library:cart` key keep their name. Export moves from the header into the Collection's drawer and still acts on it alone. Whether a detail page gets its own Export is an open question. | Readers keep what they collected; export stays in one place, as #532 decided | #532, prototype review |
| A type's table columns, its opening view, a range filter's presets, similar-entry rules, the sidebar's chapter groups, and the landing page's quick reference are registry data; a type's key line is a phrase-book sentence. | P4: a new type or ruleset configures them; P6: wording lives in the phrase book | #532 |
| A detail page's links are one list per label, the page's own source first; entries from another source read in that source's color with an Official or Homebrew tag. This replaces the separate Homebrew links section. | The owner's review: cross-source entries stand out wherever they're listed, without hiding them | #532, prototype review |
| A detail page's set lives in session storage and every page that isn't a detail page clears it. | Pages are static, so the set has to travel with the reader's tab; leaving detail pages ends it, as the owner asked | #532, prototype review |
| Rule links are underlined dotted, entry links solid. | Marks which links open a preview in place without relying on color | #532 |
| The landing page has Rules and Sources sections, anchored at `#rules` and `#sources`. | Every breadcrumb item is a link, as the owner asked, and Rules and Sources need a target | #532, prototype review |

### Site shell

| Decision | Why | Source |
|---|---|---|
| The ruleset gains an optional `edition` registry key (`dnd-5e-2024`'s "2024 rules"), shown after its `label` under the site name. | The spec names the ruleset's edition without a place for it; the registry already holds the ruleset's display data (P4) | #549 |
| The frame's pilot removes the Library menu's Rules list and Rules panel; the gallery keeps only the Filters panel. | The contents sidebar replaces the list, as the spec says, and two lists of the same links would drift | #549 |
| A rules page's count of sections is the top-level items of its table of contents, its Extensions section included; the Extensions page shows no count. | The table of contents is the page's one list of sections; the Extensions page is a list of entries, not sections | #549 |
| Without JavaScript the menu button stays hidden and, below `56rem`, the sidebar follows the page. With it, the drawer moves focus to its first link and makes the main column inert while open, and closes if the window widens past the breakpoint. | The sidebar stays reachable without the script; an inert page behind the drawer keeps keyboard focus inside it | #549 |
| Below `56rem`, search takes a second row of the top bar, under the menu button, cart, and Export. | Four controls don't fit one row at phone widths without squeezing the field; one row holds from the breakpoint up | #549 |
| "Print and capture" pages are the print and capture fragments; the print view (`/print/`) sits in the frame on screen. In print, the sidebar and top bar are hidden on every page. | The fragments have no shell; the print view is a page the reader navigates to and from | #549 |
| On desktop the gallery's filter menu sticks under the top bar, offset by `--top-bar-block-size`, the top bar's least height (`3.75rem`). The Library's viewport lock is gone. | Pages scroll as pages again, so the menu needs a known offset to stay in view; a token keeps it one value | #549 |
| Type accents: background olive, character walnut, class and subclass pine, condition slate, creature red, encounter brick, equipment umber, feat plum, item violet, map teal, module indigo, species rust, spell sea, from the prototype; `tests/site/accents.test.ts` checks each reaches 4.5:1 on the sheet and the desk, and the frame's colors on their grounds. | Every type needs an accent the sidebar swatches read; a unit test holds the contrast the spec requires | #549 |
| An official entry or primitive with no `source` counts under the official source most of its ruleset's official entries name (ties to the first by name), and under the ruleset's `label` only when none names one. The SRD's conditions and equipment count under SRD 5.2, and its source page lists them. | They are the SRD's own rules, as the prototype grouped them; a second official source named for the ruleset read as a separate book | #554 |
| Below `56rem` the closed drawer is `visibility: hidden` as well as moved off-screen, hiding once it has slid out (`step-end`) and showing at once on opening. `npm run a11y` checks the drawer's focus at 390px in a browser. | Its links stayed in the tab order; a plain visibility transition would still hide the drawer when focus moves into it. happy-dom applies no CSS visibility, so only a browser can check it | #554 |

### Landing page and routes

| Decision | Why | Source |
|---|---|---|
| An old Library link is any `/<ruleset>/` URL whose query names `q`, `sort`, or a filter (`f.…`), not only `f.type` or `q`. It goes to the first `f.type` value the ruleset has (bare, qualified, any case, encoded, or a former key), else to the `defaultType` page; a URL with none of those parameters stays on the landing page. | A link with only a sort or a filter opened the Library on its `defaultType` before, so it should still open a gallery (P9); parsing values as the gallery does keeps every link it read readable | #550 |
| `/` keeps its own redirect to the landing page, which sends an old Library link on, rather than resolving the type itself. | One rule per page, and the landing page's script already covers every case; the extra hop is a script call | #550 |
| A type's page hosts the existing gallery fixed to its type: no Type dropdown, `f.type` neither read nor written, and the type's `defaultSort` as its default sort, so its URL leaves the sort out when it is the default. The style guide's gallery, which isn't a type's page, keeps the dropdown. | The sidebar changes type, and a route that names the type shouldn't carry it in the query too; the list page ([library.md](../spec/v1.3.0/library.md)) replaces the gallery later without a URL change | #550 |
| The top bar's search opens the `defaultType` page with `?q=`, and is left out on a landing page and on a type's page, as it was on the Library. | The landing page leads with its own search; a type's page has the gallery's, and two search fields on one page compete | #550 |
| The landing page's search placeholder is "Search <defaultType plural> by name" until the search palette is built, not example queries. | Until then it searches only the names of one type, so examples like a spell's or a rule's name would find nothing | #550 |
| The landing page's subheading is the sidebar's ruleset heading, label and edition ("D&D 5e · 2024 rules"). | The spec's example names the edition; one wording for the ruleset in both places | #550 |
| A chapter tile names three of its entries spread evenly through them by name, not the first three. | The first three read as the start of the alphabet ("Aboleth, Adult Black Dragon, Adult Blue Dragon"); a spread shows the chapter's range, as the prototype does | #550 |
| Recently added shows each entry's type label as its key line until key lines are built. | The key line spec reads a type with no key line as its label | #550 |
| A `quickReference` key the rules don't have is left out when the page builds, and a test fails on it. | The build shouldn't break on a typo the test reports by name | #550 |
| The old `/rulesets/` page redirects to the landing page's `#rules`. | The landing page lists the rules pages there, as the Library's menu once did | #550 |
| `npm run a11y` checks each ruleset's landing page and the first record's type page with a filter, in place of the Library and a filtered Library. | They're the pages those URLs now lead to | #550 |

### Source pages, breadcrumbs, and the source band

| Decision | Why | Source |
|---|---|---|
| A source page's slug is its name's (lower case, accents dropped, each run of other characters a hyphen), the Uncollected group's `uncollected-<author>`; a slug a source earlier in the sidebar's order took gains `-2`, `-3`, and so on. | P9: stable, readable URLs; two authors may name a source alike, and the sidebar's order is fixed, so the numbering is too | #551 |
| Browse in the Library sets Sources to the Official box for an official source (`f.author=publisher`), the Source value for a homebrew source (`f.source`), and the author's Author value for the Uncollected group (`f.author`), which also shows that author's collected entries. | A link sets what the Library's Sources controls show checked; they have a box per homebrew source and author, but none per official source and none for "no source". Adding one is the Library's design, not this page's | #551 |
| A source page's sections list their first twelve entries by name, without key lines, and the line's "chapters" counts the types the source has entries of. | The spec's order for a set from a source page is by name; key lines come with the type lists, which design them | #551 |
| `Base.astro` draws the breadcrumb from the page's path and the name the page passes (`crumb`), and fails the build of a page below a landing page that passes none. The Extensions page reads Library › Rules › Extensions. Pages outside a ruleset, the landing page, and redirect pages have none, and print hides it. | P3 and P8: one rule for every route, and a new route can't leave its breadcrumb out | #551 |
| The source band sits under the name and the type on a detail page, in place of the source, author, and status chips; the type link stays. It names the sidebar source the entry counts under, so an official primitive's band reads its ruleset's official source. | One answer to "whose is this" across the sidebar, source pages, and the band; the type isn't part of the band | #551, #554 |
| The band is the tint (`--color-official-bg`, `--color-homebrew-bg`) with a rule on its start edge in the status color, and the badge is the status color with the tint as its text. | Both pairs are the ones `tests/site/accents.test.ts` checks at 4.5:1, so the band adds no unchecked color | #551 |
| A landing page source card is one link to its page, as a chapter tile is, and its type bar spans the card. The type bar is one component the card and the source page share. | The card is the source's entry point; one bar keeps the two drawings alike | #551 |
| `npm run a11y` checks every built source page. | The milestone added the pages | #551 |

### Prototype alignment

| Decision | Why | Source |
|---|---|---|
| A new area, `look.md`, restyles the built frame, landing page, and source pages to the prototype and is built before the Collection; the later areas take the prototype's look in their own files. | The owner's review found the built pages plainer than the prototype; every later area uses its display face, entry rows, key lines, and toast, so they come first | Owner request |
| Page titles and the titles of tiles, cards, previews, and the drawer use a display face, Alegreya at weight 500; small caps stay for section heads, stat-block labels, rules sections, and the site name. | The prototype's hierarchy: small caps on every title read as a wall of labels | Owner request, prototype |
| Lists of entries are entry rows: the name in ink, its key line in the type's accent, no underline until hover. Links in running text read in the text's color with an underline in the accent. This narrows the underline rule to running text. | The prototype's rows scan as a table of contents; red underlined lists read as a wall of links. Running text keeps its underline, so links never rely on color alone | Owner request, prototype |
| The key line moves from the type-list area to `look.md`, and a character's reads as its class and level ("Wizard 6"). | Rows on the landing and source pages, built first, use it; a character has no subclass facet for the prototype's "(Chronicler)" | Prototype |
| What a reader did (collecting, Add many, Copy link, Reset filters) is confirmed by a visible toast, one polite `role="status"` region. | The prototype's toast; a status only assistive technology hears leaves a sighted reader unsure the click worked | Prototype |
| The muted ink is a step darker than the prototype's `#6f685c`. | The prototype's value reaches 4.43:1 on the desk, under the 4.5:1 the site holds to | Prototype review |
| A source card's spine reads its status word, "Official" or "Homebrew". | The prototype's "SRD" named its one official source; a status word works for any source | Prototype review |
| The landing page keeps its Rules section, as entry rows, and source pages keep the counts in words under the type bar. | The prototype has neither, but breadcrumbs link to `#rules`, and the bar is hidden from assistive technology | Prototype review |
| The landing page's search reads "Look up anything: “grappled”, “fireball”, “aboleth”…" once the palette is built. | The prototype's "CR 5 undead" finds nothing in a palette that searches names | Prototype review |
| The top bar's palette button shows on type pages too. | The prototype's; the palette searches everything, so it no longer repeats the list's name filter | Prototype |
| The source band is bordered all round in a mid tint, with a solid status badge, in place of the rule on its start edge. | The prototype's band | Prototype |
| A rules page opens with a hero like a detail page's, and the contents list replaces the page's own Contents block. | The prototype's rules pages; two contents lists on one page would repeat each other | Prototype |
| Whether conditions leave the sidebar's chapters, as in the prototype, is an open question in `look.md`. | Dropping the entry type changes where homebrew conditions are found | Prototype review |
| A key line's slots are its type's facets, each named by the last part of its path (`{creatureType}`); `{slot:lower}` reads a value in lower case, and a variant sentence `keyLine.<type>.<slot>.<value>` reads a cantrip. A plain number in a key line is grouped by thousands. | The phrase book holds the wording, so "Rare armor", "d6 hit die", and "Evocation cantrip" need a case and a variant without code per type; the vocabulary's names stay title case for cards and filters | #562 |
| An item whose rarity varies reads "Armor, rarity varies" (`keyLine.item.rarity.varies`). | "Varies armor", the type's sentence filled as is, doesn't read as English | #562 |
| The muted ink is `#6b6458`, and the old muted ink (`#5b5246`) stays a primitive for map strokes and the common rarity. | The first step darker than `#6f685c` that clears 4.5:1 on the desk (4.71:1) | #562 |
| The card and control radii, the card and raised shadows, the focus color, the sheet, and the ink take the prototype's values in place, so every surface that reads them changes now. | They are the same roles the prototype names; a second set of tokens beside them would leave two looks until every area is restyled | #562 |
| The page, landing, and detail title sizes are applied to the source pages, the landing title, and a detail page's name now. | Every `h1` takes the display face in this change, and the tokens are what size it | #562 |
| A link to a rules page is any link whose address holds `/rules/`. | Rules sections and carded primitives live under each ruleset's `rules/` path; the markdown renderer marks no other difference | #562 |
| A source page's section head reads its count as a bare number ("329"), and Browse and See all carry a hidden context naming the section. | The spec's case; several sections share each link's words, so assistive technology needs the type to tell them apart | #562 |
| The status tag is built with the source pages, ahead of the source cards. | A source page's head shows it, and a restyle that kept the pill badge would be built twice | #562 |
| The Ghost button variant is built with the frame, for the top bar's menu button; a Ghost button with a `label` is an icon alone, shaped as an icon button. | The frame's menu button is Ghost, and Close buttons, its other icon-only uses, need the same shape | #563 |
| The Chapters line's "<n> entries" is the sum of the tiles' counts, carded primitives included. | It counts what the tiles below it count, as the sidebar does | #563 |
| A chapter tile's sample names end with "…" only when the type has more entries than they name. | Three names of a type with two entries would read as a list that goes on | #563 |
| A recent entry's source line is its source, then its author when it's homebrew ("Uncollected homebrew · bardic-inspiration", "SRD 5.2"). | The prototype's line; an official entry's author is the publisher the source already names | #563, prototype |
| A source band's and a solid status tag's white is a token, `--color-on-status`, tested at 4.5:1 on both status colors. | The spec's badge is white on the solid color; a token lets the contrast test read it | #563 |
| Sheets get their tokens (`--sheet-border`, `--sheet-radius`, `--sheet-shadow`) with the frame, and the areas that put lists, detail pages, and rules pages on a sheet read them. | No built page sits on a sheet yet; each of those pages is restyled in its own area | #563 |
| The breadcrumb's current page reads in the muted ink, as its links do. | The spec sets the whole breadcrumb in the muted ink, as the prototype does | #563 |
| The page layout renders the toast's one region on every page, so a caller needs only `showToast`, which does nothing on a page without it. | The spec's one region per page; every later area's confirmations (collecting, copying a link, resetting filters) come from islands and scripts on many pages | #564 |
| The toast's region hides by `visibility` once it has faded, so its last message leaves the accessibility tree; its corner is the control radius (`7px`, the prototype's `8px`) and it sits above every other layer (`--toast-z`). | An `opacity: 0` region would stay readable by a screen reader's cursor; the control radius is the nearest existing token | #564 |
| The style guide shows a still toast sample with no live region, beside a button that shows the real toast. | A second `role="status"` region would break "one region"; the sample lets a screenshot show the look | #564 |
| `Kbd` has a Preact and an Astro version with the same markup, and the shared-components scan fails a `<kbd>` outside the shared folder. | The search button and the palette that show keys are islands, as Button and Disclosure are; one component per pattern | #564 |
| The prototype's button shape applies to every `.button`, menu and popover toggles included, and keeps each variant's border and ground; its padding is `1rem` and its icon gap `0.5rem`, the spacing scale's nearest to the prototype's `0.9rem` and `0.45rem`. | The spec changes the shape, and Primary's colors, not the other variants' colors | #564 |
| A hovered Primary button is black (`--color-ink-deep`), and a pressed one stays on the confirm green when hovered. | The prototype's hover; a pressed button's state shouldn't flicker away on hover | #564, prototype |
| A count badge is a `count` prop on Button, rendered after the content and read with the label; `data-count="0"` marks the muted zero. White on the accent is `--color-on-accent`, tested at 4.5:1, as is the muted ink on the inset sheet. | The prototype's badge; a token lets the contrast test read it | #564 |
| Reduced motion is held by Stylelint (no literal durations in CSS), the duration tokens, and a scan that fails smooth scrolling and scripted animations under `site/src/`. | Script motion is the only kind the duration tokens can't reach | #564 |
| `look.md`'s open question, conditions in the sidebar, moves to `lookup.md`, which makes rules pages reference chapters, and stops nothing else there. | The area file leaves the spec when built; the question is about a rules page and its type | #564 |

### The Collection

| Decision | Why | Source |
|---|---|---|
| The drawer is a shared component, `Drawer.tsx`, a native modal `<dialog>`, and the shared-components scan fails a `<dialog>` outside the shared folder. `PopoverButton` is removed with the cart menu, its only user. | A modal dialog gives focus containment, Escape, and an inert page for free; one pattern, one component | #566 |
| The detail page's Collection button is named by its visible text ("Add to collection", "In collection") with `aria-pressed`; only a card's icon-only bookmark carries the entry's name. | The page is the entry, and a name that differs from the visible text fails label-in-name | #566 |
| The Collection button's accessible name is "Collection, 3 entries", the spec's naming, so the count reads as entries at every width, where the word is hidden below `56rem`. | The spec's string; "Collection 3" reads as a bare number | #566 |
| Removing an entry in the drawer shows no toast. | The toast's region sits behind the modal drawer, where it can't be seen or heard; focus moving to the next row confirms it | #566 |
| A group's place in the drawer follows the entries now collected, so removing a type's first-added entry can move its group. | The spec orders types by first added; recomputing keeps one rule rather than remembering removed entries | #566 |
| The drawer's entry rows sit in one column, and an entry it hasn't described yet reads as "…", or its id if library.json failed to load. | The drawer is narrower than two columns; the cart menu's fallback | #566 |
| Every page's header gets the library's facet data (about 4 KB), read once per build, to compute key lines in the browser; `library.json` gains no field. | Key lines read ref names and groups, which only the facet data holds; the index's shape stays as it is | #566 |
| Until #567 moves Export into the drawer, Export stays in the header beside the Collection button, and Clear waits with the drawer's foot. | The pilot builds the head and body; the foot is the next task | #566 |
| The drawer's foot shows only while the Collection holds entries, not as disabled buttons under the empty state. | The empty state already says what to do; "Export 0 entries" and a Clear with nothing to clear offer nothing | #567 |
| "Export <n> entries" is a muted eyebrow that names the formats' group (`role="group"`), so each button is named by its format alone. | One title gives the count once; a screen reader hears the group's name on entering it | #567 |
| Clear collection empties the Collection at once, with no confirmation or toast, and focus moves to Close. | Removing a row works the same way; the toast sits behind the modal drawer; Close is where focus goes when the last row leaves | #567 |
| A link button is a new shared Button variant, `link`: ink underlined in the accent, with no border, ground, or inline padding. | Several areas call for one (Clear collection, Clear all, Show all); one variant keeps them alike | #567 |
| `MenuButton` is removed with the header's Export, its only user. | No other control opens a menu of choices; a later design can bring it back | #567 |
| The no-"cart" check runs in `npm run a11y`, the one check that reads the built site, and scans the interface's text (outside `main`, and in buttons, labels, dialogs, and status regions, plus `aria-label`s and placeholders), not the library's. | Vitest runs before any build in CI; SRD rules text names a cart among vehicles, and the library's text is faithful to the SRD | #567 |
| The open question on a detail page's own Export moves to v2.0.0's Spec Considerations issue (#370) as `collection.md` leaves the spec. | It stays undecided, and v1.3.0's export is in one place | #567 |

### Type lists

| Decision | Why | Source |
|---|---|---|
| The flags column shows the type's toggle filters, the facets that read true or false, each lettered by its label's first letter, and its header joins the letters ("C · R"). | The spec names the flags by their filters; the toggles already list them in order | #569 |
| A true boolean column reads "Yes", and a false one a dash, as a missing value does. | The spec gives no boolean cell; a dash keeps rows quiet where most values are false | #569 |
| A card-only facet's column, like the flags, has no sort button. | Card-only facets are offered as no sort, and the header sorts what the Sort select offers | #569 |
| Source is a sort choice after the type's facets, in the select and on the Source header. | The spec makes Source a column, and every column but the flags sorts | #569 |
| The count line's total counts every entry of the type from every source, and "475 creatures from 3 sources" shows while the list shows them all. | The spec's two forms; counting the default scope only would hide homebrew from the total | #569 |
| A card's subtitle is left out when it says only the type's label or repeats its summary, and a card keeps its art when the entry has some. | "Says more than the type's label"; an encounter's subtitle is its summary, which the card already shows; the spec's card drops neither | #569 |
| Subtitles come from the build as an island prop, keyed by URL, not as a `library.json` field. | The index's shape stays as it is, as for key lines; one type's subtitles are small | #569 |
| The Table \| Cards switch isn't kept in the URL; the list opens in the registry `view` each time. | The spec names no parameter; the view isn't part of what a link selects | #569 |
| `cardFields` is removed from the registry, and a module's length and levels show as its columns. | Cards show the key line, so nothing reads the key; P3 | #569 |
| The new interaction patterns are shared components: `Popover`, `PressButton`, `Segmented`, `RemoveChip`, and `SortButton`. | The shared-components scan holds every button and `aria-expanded` to the shared folder; one pattern, one component | #570 |
| A range preset's open end is `null` in the registry, and a preset reads "17+" where a range reads "17…". | JSON has no infinity; the spec writes both forms | #570 |
| The Source button is active, with a count, only while Sources differ from the default. | A fresh list's Official isn't a narrowing, as the active filters bar reads it | #570 |
| The active filters bar's chips come in order: the search, Sources beyond the default, ranges, then values, and the ruleset filter's chip reads "Source: <ruleset label>". A number under chips reads with its filter's label ("Level 1"). | The spec's examples; a bare "1" doesn't say what it filters | #571 |
| Removing the last Sources chip returns Sources to the default, and Clear all also clears the search. | An empty set shows nothing, which no chip asks for; the search has a chip, so Clear all clears it | #571 |
| Add to collection's label counts the entries shown, and its toast counts the entries it added. | The button says what it offers; the toast says what happened when some were already in | #571 |

### Orchestration

| Decision | Why | Source |
|---|---|---|
| An orchestrator session may work the dev queue by spawning one worker session per issue. It edits no file, pushes nothing, and decides nothing an issue or the spec leaves open; workers interpret and build as any dev session does. Its prompts and run order are in `docs/orchestration.md`, shaped as `docs/routines.md` is. | The owner's direction: interpretation stays with sessions that read the spec in full, and a change to the run order lands through a reviewed PR | #558 |
| The orchestrator runs on `sonnet` at `medium` effort, and workers and planning workers on `opus` at `high`, named by family. | Orchestration follows rules over many turns on a growing context, so a cheaper model per turn pays; spec interpretation is where capability pays. A family name takes the latest model without a doc change | #558 |
| A planning worker turns a spec area into its milestone issue and ordered task sub-issues; the orchestrator only reads the Areas table's order. | Splitting an area into tasks is interpretation | #558 |
| Orchestration state is a claim comment with an `orchestrator:claim` marker on the issue, naming the session. | P12: sessions have no memory, so a fresh orchestrator rebuilds from GitHub | #558 |
| Workers watch their own PRs, fix their conflicts by merging `main` in, and squash-merge them when ready; the orchestrator checks in every 30 minutes, merges a ready PR the worker left open, and archives the worker. | A PR's events reach only one session, and routing them through the orchestrator would cost it a turn each | #558, this PR |
| Tasks in one tracking issue run one at a time, in order, and at most two workers run at once. | A task's place in the order is read without judgment, its dependencies aren't; the cap bounds spend | #558 |
| The orchestrator reports unparented issues and twice-failed workers to the owner instead of placing or retrying them. | Placing an issue is judgment (`AGENTS.md` "Dev Queue"); a second failure suggests a problem a retry won't fix | #558 |
| A worker merges its own PR, and the orchestrator is the fallback for a ready PR still open at a check-in. A PR is ready when its CI is green, it has no conflict, every review thread on it is resolved, and no review requests changes. A PR red, conflicted, or held by a review across two runs goes in the orchestrator's report. | The owner's direction: the session that holds the PR's context closes it out, and green CI is the gate. An unanswered review comment or a review requesting changes holds the merge, since the worker answers it first. A merge is not a push to `main` | this PR |
| The order work is built in is `spec/roadmap.md`: the open version's milestones, then its Spot Fixes issue while no milestone is open, then the tracks. The active queue is the first open tracking issue in that order, and the `queue` label is removed. Issues found along the way are placed under the active queue and never added to the roadmap. | Sessions had to move a label by hand as milestones closed; the order was already in the version spec and the tracks table, so one file names it and the active queue follows from it | this PR |
| The orchestrator closes a milestone's tracking issue once every sub-issue is closed. Spot Fixes and the tracks are never closed. | Closing is reading a fact on GitHub, not judgment, and a labeled queue no longer needs the owner to move on; the owner's review of each PR has already happened | this PR |
| A worker paused by a usage limit is resumed with a message to its own session, not archived and respawned, and the pause doesn't count toward the two-failure limit. | The session holds the work and context so far, and a pause isn't a failure | this PR |
| A milestone is one or two tasks, each as much as one session can build and merge without compacting, split only where the first PR leaves `main` complete and grouped by the code they touch. The pilot is no longer a task of its own: the hardest cases go first, in the first task. | Each task pays a cold start and a PR cycle, so many small tasks spent the usage window on overhead; recent diffs of 1,000 to 1,500 lines with docs fit one session. Running tasks in parallel was rejected: it spends the same tokens faster | this PR |
| A session whose context is filling hands off instead of compacting: it pushes a clean state, leaves a draft PR describing what remains, and reports `handoff`. The orchestrator spawns a fresh worker to continue; a handoff isn't a failure, and an issue handed off twice goes to the owner to split. | Compaction loses detail silently, while the branch and the PR description are a complete record (P12) | this PR |
