# AGENTS.md

How work is done in this repo, by agents or humans. [`docs/`](docs/README.md)
describes *what is built*, including CI, lanes, labels, and repository
settings. The development tracks' specs, [`spec/tracks/`](spec/tracks/README.md),
and a version spec while one is open, hold the design that isn't built yet. This file covers *how to work*, and defers to them wherever they
overlap.

Sessions start with no memory of earlier ones. Decisions, follow-ups, and
open questions go into the docs, the specs, issues, and PR descriptions,
never only into a chat. Because they do, a session can stay small: one issue
per session, and a new session for the next.
A long session costs more on every turn as its context grows, and one that
compacts loses detail it can't get back, so a session whose context is filling
before its issue is done hands off instead ("Dev workflow").

## Lanes

Every PR is in exactly one lane ([Work lanes](docs/workflow.md#work-lanes)):

- **Content:** entries and art under `content/` and `assets/images/`.
  Routines open these PRs on `gen/` and `revise/` branches, using the
  `generate` and `revise` skills ([`docs/generation.md`](docs/generation.md)). Hand-made
  entries go on `manual/` branches.
- **Development:** everything else, including the docs and the specs, on
  `dev/<short-description>` branches. A dev PR touches content only as a
  deliberate migration; the labeler adds the `migration` label to it.

## Rules

- **Never push to `main`.** Every change is a PR.
- **Don't invent behavior.** When the docs or a spec are silent,
  ambiguous, or wrong,
  ask whether a different reasonable choice would change behavior that
  something else depends on.
  - If it wouldn't, decide by the principles in
    [`docs/decisions.md`](docs/decisions.md) and record the choice in the
    PR's "Decisions" section. The owner's merge confirms it.
  - If it would, stop that item and ask (the user, or on the issue). For
    version or track design, the question goes into the area's or track's
    "Open questions" in the version spec or
    [`spec/tracks/`](spec/tracks/README.md) through a small PR, before any
    code that depends on it. Carry on with the items that are clear.
- **Record decisions where they're made.** A PR that makes a decision lists
  it under "Decisions" and adds its row to
  [`docs/decisions.md`](docs/decisions.md) in the same PR.
- **A dev PR that changes behavior updates the docs in the same PR.** It
  describes what now exists in `docs/`, and deletes the part it built from
  its spec, so `main` is complete after every merge.
- **One issue per PR.** Out-of-scope work becomes an issue, not a `TODO`
  or a drive-by change. An issue that lists several items gets one PR, not
  one per item (see "Tracking work").
- **No version names outside the record.** Code (comments, test names,
  messages) never names a version or a stage of building one. Docs describe
  what exists now, not when it arrived ("now that X is built"). When and why
  something changed goes in [`CHANGELOG.md`](CHANGELOG.md) and
  [`docs/decisions.md`](docs/decisions.md). A doc names a version only where
  releases are its subject, as [Releases](docs/workflow.md#releases) does, or
  to cite a tag or an issue by its title.
- **Docs cover the repo.** Docs, specs, and tests describe what is in the
  repo: code, config, skills, scripts, and the prompts a routine runs.
  Whether a routine is set up, scheduled, or turned on, and other practices
  kept outside the repo, aren't documented or tested here.
- **The build runs on Linux and Windows.** Every npm script, and every script
  it runs, works the same in both, so no script uses shell syntax or a
  Unix-only command: set a variable or touch files from a Node script
  instead. CI runs only on Linux, so `tests/portable-scripts.test.ts` checks
  the npm scripts ([Repository layout](docs/architecture.md#repository-layout)).
- **Never skip, disable, or weaken a test or check to get green.**
- **Never rewrite pushed history** (no amend, rebase, or force-push). To catch
  up with `main`, merge it in.

### Content rules

Every content session, routine or not, follows these:

- Generate and revise content only through the `generate` and `revise`
  skills, and follow them exactly.
- Routines take only `request`, `import`, and `revise` issues.
- **Never change an entry's `id` or move its file.**
- **Never write a value the ruleset derives.** Write inputs, use tokens for
  derived numbers in prose, and use `adjust` only for a deliberate deviation
  ([Inputs and derived values](docs/rulesets.md#inputs-and-derived-values),
  [Text tokens](docs/rulesets.md#text-tokens)).
- Run `npm run validate` and the
  [Self-review](docs/generation.md#self-review) before every push; never push
  a failing batch.
- SRD-only rules and the blocklist apply to every text field
  ([Blocklist](docs/licensing.md#blocklist)).
- SRD entries are reproduced faithfully; custom entries never reuse an SRD
  entry's exact name or an SRD proper noun
  ([SRD and custom entries](docs/content-model.md#srd-and-custom-entries)).
- Mark review replies with `<!-- routine:handled -->`.

## Dev workflow

1. **Read** the task and the docs and spec sections it touches.
2. **Branch** from `main` as `dev/<short-description>`.
3. **Write tests first** for new behavior, using Vitest suites and fixtures
   in `tests/`. Bug fixes come with a test that fails before the fix.
   Before changing the shape of stored data, find every test and fixture that
   builds entries of that type and fix them in one pass, not by rerunning the
   suite until it passes. A test that validates library entries loads the
   whole library, minus only the types its own fixtures stand in for, so a
   new link in content can't leave its library unresolved.
4. **Update the docs as you go.** In the same PR, update the `docs/` files
   that describe what changed, delete the part you built from its spec,
   and add a row to `docs/decisions.md` for each decision the PR makes (see
   "Rules"). A renamed heading means updating its citations; the link check
   catches any you miss.
5. **Run the dev-lane checks** (below) before every push. While iterating,
   run only the affected test files (`npm test -- <path>`) and keep output to
   the failures; the full suite runs once, before the push.
6. **Open a PR** from the [`dev.md`](.github/PULL_REQUEST_TEMPLATE/dev.md)
   template, titled `<area>: <summary>`. Use the area label as `<area>`
   (`ui`, `ruleset`, `generation`, `ci`), or `docs`, `spec`, `scripts`, or
   `config` where none fits, and `release` for a release PR
   ([Releases](docs/workflow.md#releases)). PRs are squash-merged with the title as the
   commit message, so `git log` on `main` reads one line per change. Link
   the issue with `Closes #N`. A `ui` PR adds screenshots at 390, 820, and
   1440px ([UI screenshots](docs/workflow.md#ui-screenshots)).
7. **Watch it to green.** Fix red CI and conflicts on the same branch, and
   answer review comments.

**Keep the context small.** Most of a session's context goes to reading and
tool output, not to the diff it writes. Read only the docs and spec sections
the task touches, keep test and CI output to the failures, and hand broad
searches to a subagent where the agent has one, so only its findings come back.

**Hand off before compacting.** When a session's context is filling before its
PR is ready, it stops at a clean point instead of letting the context compact:
it commits and pushes what builds and passes, opens the PR as a draft if none is
open, writes in the PR description what is done and what remains, stops
watching the PR, and reports a handoff. A fresh session continues the same
issue from the branch and the PR, merging `main` in first if it has moved.

Docs-only changes skip step 3. To explore an idea without committing to it,
use a `spike/<question>` branch and a draft PR. The lane check rejects that
prefix, so a spike can't merge. Record what you learned, then close the PR.

## Tracking work

Each milestone is a tracking issue holding its "done when" and its tasks as
ordered sub-issues. So is each development track ("Tracks" below), which has
no end of its own. So is the "Spot Fixes" issue when no milestone is open
("Dev Queue" below). GitHub's milestone feature isn't used. Content issues
follow [Requests](docs/generation.md#requests).

A dev issue states what to do, the docs or spec section it implements,
and how to tell it's done.

### Task size

A task is as much as one session can build, see through review, and merge
without its context compacting. A diff of 1,000 to 1,500 lines, docs included,
fits. A milestone is one or two tasks:

- **Split only at a seam** where the first task's PR leaves `main` complete
  (see "Rules"). An area that fits one session is one task.
- **Group by the code the work touches,** not by the spec's headings, so no
  session re-reads code a sibling task already loaded.
- **The hardest cases go first,** in the first task, so what they teach shapes
  the rest of the area.
- **A task that hands off twice is too large:** it goes back to the owner to
  split.

Bundle small related dev issues (a few lines each, same area) into one issue
and one PR, and close the originals as duplicates. Only a larger change stays
a sub-issue of the bundle, with its own PR.

An issue with several items, such as a list of problems found in one pass, is
fixed in one PR with one commit per item, so each reads on its own in review
and the owner merges once. Title it by the area most of it touches. An item
waiting on a spec decision doesn't hold up the rest: open the PR with the
items that are ready, and add the others as commits once they're decided, or
in a follow-up PR if the first has merged. Split an item into its own
sub-issue and PR only when it's too large to review alongside the others.

### Tracks

A development track is ongoing work outside a version's build, such as
Integrations (#315), Images (#316), and Rulesets (#403). Its unbuilt design
is one file in [`spec/tracks/`](spec/tracks/README.md). An approved design can
be amended at any time by a small PR to it that the owner merges. A task
deletes the part it builds, and an open question there stops that part.

### Version spec

A version's unbuilt design is a folder, `spec/v<version>/`, with a README and
one file per area in build order. Each area becomes a build milestone, in that
order. It works as a track's file does: an approved design is amended by a
small PR, a task deletes the part it builds, and an open question stops that
part. When only its README is left, the version's close-out removes the
folder, and design still open moves to a track or to the next version's
"Spec Considerations" issue. The open version spec is
[`spec/v1.3.0/`](spec/v1.3.0/README.md).

### Testing backlog

Checks that need a human or a live service, such as repository settings
(branch protection, Pages source) or behavior seen only on GitHub, are not
milestone completion criteria. A milestone's "done when" lists only what its
own PRs and CI can prove. File each such check as its own issue, and
aggregate related checks into one issue with a checklist where possible. Keep
them under a "Testing backlog" issue, outside the dev queue's pick order, so
a pending manual check never blocks a milestone or the next task.

### Accessibility review backlog

UI work gets its accessibility review at the end of its milestone, in the
milestone review ([Milestone review](docs/workflow.md#milestone-review)). UI
work that isn't part of a milestone, such as a track's, is flagged for the
next one: the session that opens its `ui` PR adds an item for it to the list
in the "Accessibility review backlog" issue's body, not a sub-issue. Like the
Testing backlog, the issue sits outside the dev queue's pick order and blocks
nothing. The next milestone review takes up every item in it.

### Dev Queue

The [roadmap](spec/roadmap.md#order) sets the order: the open version's
milestone issues, then, when none is open, its "Spot Fixes" issue, then the
track issues. Their sub-issues (GitHub's order) are one queue. Work earmarked
for a future version goes in that version's "Spec Considerations" issue (#532
for v1.3.0, #370 for v2.0.0), outside the queue; work for a version being
built is an amendment to its spec.

- **The active queue** is the first open tracking issue in the roadmap's order
  ([Active queue](spec/roadmap.md#active-queue)). No label marks it. "Place"
  and "Pick" start there, and the tracks come after it.
- **No open milestone:** new dev issues go under the version's Spot Fixes
  issue ([Order](spec/roadmap.md#order)).
- **Place** every new dev issue with `sub_issue_write`. Put it before the
  first issue that depends on it, and say why in a comment. If unsure, leave
  it unattached and ask the user.
- **Pick:** place any unparented issues first, then take the first open
  task, depth-first, with no unmerged dependency. If it has an open PR, work
  that PR's CI and comments instead. If that PR is only waiting on human
  review, stop and say so. A milestone waiting only on a human check doesn't
  block the next one.

### Orchestration

An orchestrator session may work the queue by spawning one worker session per
issue ([`docs/orchestration.md`](docs/orchestration.md)). It follows rules and
interprets nothing: it edits no file, pushes nothing, and decides nothing an
issue or the spec leaves open. It resumes a worker paused by a usage limit,
squash-merges a worker's ready PR only as a fallback, and closes a milestone's
tracking issue once every sub-issue is closed. A worker is an ordinary
dev session doing one issue. It follows everything in this file, fixes its PR's
conflicts by merging `main` in, squash-merges the PR once CI is green, its
review threads are resolved, and no review requests changes, and ends its turn
with the report its prompt names.

## Commands

The npm scripts are listed in
[Repository layout](docs/architecture.md#repository-layout).

| Task | Command |
|---|---|
| Install | `npm ci` |
| Validate every entry | `npm run validate` |
| Build the index and the site | `npm run build` |
| Types, `astro check`, Stylelint, links | `npm run check` |
| Cited docs, headings, and links resolve | `npm run links` |
| Unit tests | `npm test` (one file: `npm test -- <path>`) |
| Accessibility checks on the built site | `npm run a11y` |
| Run the site locally | `npm run dev` |

**Before every push**, run what CI runs for the lane
([CI checks](docs/workflow.md#ci-checks)):

- **Content:** `npm run validate`, `npm run build`, and `npm test`, as part
  of the [Self-review](docs/generation.md#self-review). CI runs only the
  first two.
- **Dev:** those two, then `npm run check` and `npm test`. The PR that
  closes a milestone also runs `npm run a11y`, gets the `milestone` label
  ([Milestone PRs](docs/workflow.md#milestone-prs)), and files the
  milestone's accessibility review ([Milestone review](docs/workflow.md#milestone-review)).
- **Docs-only** (only root Markdown other than `ATTRIBUTION.md`, `docs/`
  other than `docs/routines.md`, and the dev and Markdown issue templates;
  [Docs-only PRs](docs/workflow.md#docs-only-prs)): CI runs only the lane
  rules and the link check, so run `npm run links`.
- **Text-only** (docs plus Markdown under `spec/`, `.claude/skills/`, or the
  guidelines, `docs/routines.md`, `ATTRIBUTION.md`, or the content PR
  template;
  [Text-only PRs](docs/workflow.md#text-only-prs)): `npm run links` and
  `npm test`.
