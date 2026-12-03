# v1.3.0 spec

The design for v1.3.0 that isn't built yet: a UX revision of the Library and
the site's chrome, from the design brief in the v1.3.0 Spec Considerations
issue (#532).

## What this is

- **Only unbuilt design.** What the library does now is in
  [`docs/`](../../docs/README.md) and the code. A change to existing behavior
  is written relative to them.
- **Never read by routines.** It sits outside `docs/`, and no skill,
  guideline, or routine prompt cites it.
- **Emptied by building it.** The PR that builds a part deletes it here,
  updates the docs to describe what now exists, and adds the reasons to
  [`docs/decisions.md`](../../docs/decisions.md). The version is built when
  only this README is left, and then the folder is removed.

## Areas

One file per area, in build order. An area's order is its milestone's number,
and a built area leaves the table. Each area depends on the ones before it
that its front matter names.

| Order | Area | Design issue | Builds |
|---|---|---|---|
| 3 | [`look.md`](look.md) | #532 | The prototype's look for the built frame, landing page, and source pages, and the standards later areas use: a display face, entry rows and key lines, section heads, status tags, and a toast |
| 4 | [`collection.md`](collection.md) | #532 | The cart renamed the Collection: a bookmark everywhere, and a drawer that lists, clears, and exports it |
| 5 | [`library.md`](library.md) | #532 | A list page per type: a sortable table or cards, filter buttons with popovers, active filter chips, and a preview pane |
| 6 | [`entry-page.md`](entry-page.md) | #532 | Detail pages as a sheet and margin, the source band, similar entries, and previous and next within the reader's set |
| 7 | [`lookup.md`](lookup.md) | #532 | A search palette over entries and rules, rule previews in place, and rules pages as reference chapters |

The prototype these areas describe is on the `spike/sourcebook-prototype`
branch (`prototype/README.md`), which never merges. Where an area and the
prototype differ, the area holds; every difference is a decision in
[`docs/decisions.md`](../../docs/decisions.md).

Each area becomes a build milestone, in this order, which is the first part of
the [roadmap](../roadmap.md#order). Each milestone starts with a pilot on the
area's hardest cases.

## Area files

Area files take the shape of a track file
([Track files](../tracks/README.md#track-files)): front matter with the
design issue and the areas it depends on, then the same sections in the same
order. `depends` names other areas in this folder.

## Checks

`tests/stage-spec.test.ts` checks every area file as it checks a track file
([Checks](../tracks/README.md#checks)), with dependencies resolved within
this folder. `npm run links` checks citations of
`spec/v1.3.0/<file>.md#<heading>`
([Link check](../../docs/workflow.md#link-check)).

## Working with the spec

- **An approved design can be amended at any time** by a small PR here that
  the owner merges.
- **A gap found while building** follows the rule in `AGENTS.md` "Rules":
  either the session decides it and records the decision in its PR, or the
  question goes into the area's Open questions.
