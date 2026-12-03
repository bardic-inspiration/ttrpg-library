# Roadmap

The order the library is built in, and where the work found along the way
goes. It holds no design: each milestone's and track's design is in its own
spec file, and what is built is in [`docs/`](../docs/README.md). This file sits
outside `docs/`, and no skill, guideline, or routine prompt cites it.

## Order

The roadmap is a list of tracking issues. Each holds its tasks as ordered
sub-issues ([Tracking work](../AGENTS.md#tracking-work)), so the roadmap is
also the dev queue's order ([Dev Queue](../AGENTS.md#dev-queue)). Work goes in
this order:

1. **The open version's milestones**, in the order of the Areas table in its
   spec ([`spec/v1.3.0/`](v1.3.0/README.md#areas)). Each area is one
   milestone, a tracking issue titled `v<version> Milestone <order>: <area>`.
2. **The version's Spot Fixes issue**, titled `<version> Spot Fixes`, taking
   its turn only while no milestone is open. `<version>` is the latest
   release's tag (`v1.1.0`), or the open spec's version if there is no
   release. It is created when it's needed and missing.
3. **The development tracks**, in the order of the Tracks table in
   [`spec/tracks/`](tracks/README.md#tracks).

Outside the order: each version's "Spec Considerations" issue (#532 for
v1.3.0, #370 for v2.0.0) holds work earmarked for a version not yet being
built, and the Testing backlog and Accessibility review backlog hold checks
that need a person. None of them is picked from.

## Active queue

The active queue is the first open tracking issue in the order above: the
lowest open milestone, or Spot Fixes when none is open. Placing a new issue and
picking the next task both start there, and the tracks come after it. A
milestone closes when every one of its sub-issues is closed; the version is
ready for its close-out when no area is left in its spec. Spot Fixes and the
tracks have no end of their own and stay open.

## Issues created along the way

An issue found while building (a gap, a follow-up, a bug) is filed and placed
under the active queue's tracking issue, before the first issue that depends
on it ([Dev Queue](../AGENTS.md#dev-queue)). It doesn't go in this file: the
roadmap lists tracking issues, never tasks. Work for a later version goes in
that version's Spec Considerations issue. The order changes by a small PR that
the owner merges, like any amendment to a spec.
