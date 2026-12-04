# Workflow

## Purpose

How changes reach `main`: the two work lanes and the rules that keep them
apart, the CI that checks every PR, deployment, repository settings, and what
review covers. How to work day to day (branching, tests, the dev queue) is in
[`AGENTS.md`](../AGENTS.md).

## Behavior

### Work lanes

One repository holds two kinds of work. **Content** is entries and art, made by
routines. **Development** is everything that decides how content is validated,
generated, and shown. They share the ruleset module, so a schema change and the
migration of every affected entry land in one commit; separate repos would turn
that into a cross-repo version dance. The lanes are kept apart by enforced rules
within the one repo, not by convention.

| | Content lane | Dev lane |
|---|---|---|
| Purpose | Add, revise, or remove entries and art | Change the ruleset module, config, site, scripts, workflows, skills, docs, specs |
| Paths it may change | `content/**`, `assets/images/**`, `ATTRIBUTION.md` | Everything else; content paths with the `migration` label, which the labeler adds |
| Branch prefixes | `gen/`, `revise/` (routines), `manual/` (hand-made entries) | `dev/`, `dependabot/`, or any branch without a content prefix (such as a web-editor `<user>-patch-1`) |
| Opened by | Routines, or the owner for `manual/`, or a session the owner starts for SRD work | The owner, or a Claude session the owner starts |
| Lane label (auto) | `content` | `dev` |
| Area labels (auto, from paths) | none | `ui` (`site/**`), `ruleset` (`rulesets/**` except guidelines), `generation` (`rulesets/*/guidelines/**`, `.claude/skills/**`, `config/defaults.json`, `docs/routines.md`), `ci` (`.github/**`), `migration` (`content/**`, `assets/images/**`) |
| Issue templates and labels | Content request (`request`), import request (`import`), revise request (`revise`) ([generation.md](generation.md#requests)) | Bug report (`bug`), feature request (`feature`), UI refinement (`ui`) |
| PR template | `content.md`, filled by the routine | `dev.md`: what and why, decisions, testing, screenshots for `ui` ([UI screenshots](#ui-screenshots)), migration notes |
| PR title | `Add <n> <type> entries`, `Revise <ids>: <reason>` | `<area>: <summary>`, such as `ui: tighten stat-block spacing` |
| CI | Content checks | Full checks |
| Review focus | Balance, tone, originality, licensing | Code, design, behavior, docs accuracy |

Merges are squashed with the PR title as the message, so `git log` on `main`
reads as two visibly distinct streams: "Add/Revise …" for content and
"`<area>:` …" for development.

**Guidelines count as development.** A guideline edit changes every future
generation run, so it's reviewed as behavior (`generation`), not as content. So
are the skills, the defaults file, and the routine prompts.

**Routines work only the content lane.** They take only `request`, `import`,
and `revise` issues and push only `gen/` and `revise/` branches. Dev issues are worked in
sessions the owner starts, on `dev/` branches.

### Lane rules

The `lane` job enforces these:

- A PR's lane comes from its branch prefix: `gen/`, `revise/`, and `manual/` are
  content; every other branch is dev. `spike/` branches get no lane and fail, so
  a spike can't merge.
- A content PR fails if it changes any path outside `content/**`,
  `assets/images/**`, and `ATTRIBUTION.md`, so routines can't alter schemas,
  guidelines, config, or the site, even by accident. `ATTRIBUTION.md` is
  there for an import's credit line ([Imports](generation.md#imports)).
- A dev PR that changes `content/**` or `assets/images/**` gets the `migration`
  label from the labeler, and fails without it. The label keeps every content
  change made by code visible in review, and needs no manual step. A migration
  PR's body states what changed in the entries and why.
- The labeler adds `migration` a few seconds after the run starts, with the
  workflow's `GITHUB_TOKEN`, and GitHub starts no new run for a label event made
  with that token. So when a dev PR changes content and its event payload lacks
  `migration`, the `lane` job reads the PR's current labels every 5 seconds for
  up to a minute, and passes once the label appears. It fails if the label never
  comes, or the labels can't be read. Label events from people still re-run the
  job, so removing `migration` by hand fails the PR again.

### Labeling

`actions/labeler` runs in `labeler.yml` on `pull_request_target`, configured by
`.github/labeler.yml`: lane labels from the branch prefix, area labels from the
changed paths. `migration` combines the two: it goes on a PR whose branch has no
content prefix and that changes content paths. The labeler only reads PR
metadata and changed paths; it never checks out or runs PR code.

### CI checks

`validate.yml` runs on `pull_request` to `main` (`opened`, `synchronize`,
`reopened`, `labeled`, `unlabeled`, so label changes re-run the checks):

1. **`lane`** gets the lane from the branch prefix, lists changed paths against
   the base, applies the lane rules with `scripts/lane/`, and runs the link
   check ([Link check](#link-check)). It outputs the lane, whether content
   changed, whether the PR is docs-only or text-only, whether it has the
   `milestone` label, whether it changes the fixture rulesets
   (`tests/fixtures/originals/` or `tests/originals/`) or has that label,
   whether validation is needed (`validate-needed`), and whether the Astro
   site build is needed (`site-build-needed`). Its scripts use only Node
   built-ins and run on Node's type stripping, so it skips `npm ci`.
2. **`content-checks`** (PRs that aren't docs-only or text-only and have
   `validate-needed`, after `lane`): set up the latest Node 22 release
   (`check-latest`, so a runner's older cached patch can't fail Astro's engine
   check) with npm cache, `npm ci`, and `npm run validate`. When
   `site-build-needed` is true, it runs `npm run build`—with `SITE_SAMPLE=1`
   on non-milestone PRs (building one representative entry per ruleset and type
   alongside all index, rules, source, and landing pages) and the full site on
   `milestone` PRs—and uploads the built site as an artifact for 7 days. When
   `site-build-needed` is false (such as a content-only PR), it runs
   `npm run build:index` instead of building thousands of HTML pages. When
   content changed, `scripts/pr-summary/` writes the job summary from the
   validator's result for the PR: a table of the changed entries with name (a
   component's as "Parent › Name"), type, summary field (its facet's label
   and value, "Level: 3"), and summary, a removed entry's read from the merge
   base; for each changed creature, its AC, derived HP, and each action's
   attack bonus, DC, and damage with its average; every warning the validator
   reports, which includes every formula adjustment; and the new back-links,
   each link from a changed entry to a target its merge-base version didn't
   link to, labeled as the target's page labels it, without the links among a
   page's own parts.
3. **`dev-checks`** (dev lane, not docs-only, after `lane`, alongside
   `content-checks`): `npm run check` (types, `astro check`, Stylelint, the link
   check) and `node scripts/lane/test-cli.ts`. A text-only PR skips
   `npm run check`. On `milestone` PRs or changes to shared test
   infrastructure (`scripts/validate/`, `lib/`, `tests/helpers.ts`,
   `vitest.config.ts`, `package.json`, `package-lock.json`), `test-cli.ts`
   runs the full `vitest run` suite; otherwise it runs `vitest run --changed`
   against the base commit plus any test suites whose non-imported inputs
   (schemas, config, content, guidelines, skills, `.github/`, `spec/`) changed.
4. **`originals`** (dev lane, when the fixture rulesets changed or on a
   milestone PR, after `lane`): `npm run test:originals`, the fixture
   rulesets' own tests ([Fixture rulesets](rulesets.md#fixture-rulesets)),
   then `npm run build:originals`, their site, uploaded as an artifact for 7
   days and never deployed ([Library root](site.md#library-root)).
5. **`a11y`** (milestone PRs only, after `content-checks`): caches
   Playwright's Chromium binary by `package-lock.json` hash and runs
   `npm run a11y` against the built site artifact ([Milestone PRs](#milestone-prs)).
6. **`validate`** always runs and needs all of the above. It passes only if each
   succeeded or was skipped by lane, by docs-only or text-only, for want of
   validation-affecting changes, for want of a change to the fixture rulesets,
   or for want of the `milestone` label. It's the single required status check,
   so branch protection never depends on which jobs a lane runs.

Content PRs get fast feedback, since they can't change code; dev PRs get the
types and affected tests; a milestone PR gets every check and the full site build.

### Docs-only PRs

A PR is docs-only when it changes at least one path and every changed path is
one no code, test, or build reads: a Markdown file at the repo root other than
`ATTRIBUTION.md`, anything under `docs/` except `docs/routines.md`, a Markdown
issue template, or `.github/PULL_REQUEST_TEMPLATE/dev.md`. It runs only the
`lane` job, so the lane rules and the link check still apply. `ATTRIBUTION.md`
is left out because `npm run import` rewrites it and a test checks the result
([Imports](generation.md#imports)). The list is `isDocsPath` in
`scripts/lane/`. When a test, script, or the build starts reading one of these
paths, remove it from the list in the same PR.

### Text-only PRs

A PR is text-only when it isn't docs-only and every changed path is docs or
Markdown that tests read but no build, type, or style check does: anything under
`spec/`, `.claude/skills/`, or `rulesets/*/guidelines/` ending in `.md`,
`docs/routines.md`, `ATTRIBUTION.md`, and
`.github/PULL_REQUEST_TEMPLATE/content.md`. It skips
`content-checks`, and `dev-checks` runs only `npm test`; the lane job's link
check still applies. The list is `isTestTextPath` in `scripts/lane/`. When the
build, `validate`, or a type or style check starts reading one of these paths,
remove it from the list in the same PR. Any other change (code, config, schemas,
content, issue forms) gets the full checks.

### Milestone PRs

The PR that closes a milestone's last task carries the `milestone` label, added
by hand. It gets every check whatever its paths, so it is never docs-only or
text-only, and it adds the `a11y` job: `npm run a11y` against the built site
([Accessibility](styling.md#accessibility)). Adding the label re-runs
`validate`. Other PRs don't run the accessibility checks; UI work outside a
milestone waits for the next one ([Milestone review](#milestone-review)).

### Milestone review

Each build milestone ends with one comprehensive accessibility review against
WCAG 2.2 AA, by a human with a keyboard and a screen reader. The session that
opens the milestone PR files it as a `test` issue under the Testing backlog,
titled `Milestone <n> WCAG 2.2 AA review: <what it added>`, with:

- **Pages:** the entries and pages that show what the milestone added.
- **Checks:** a checklist of what axe can't prove, such as heading order,
  table headers, link names out of context, keyboard order and focus, reflow
  at 320px and 200% zoom, and the token contrast pairs when the milestone
  changed colors ([Accessibility](styling.md#accessibility)).
- **Done when:** each box is checked by a human, and anything found is filed as
  a `ui` issue.

Like every Testing backlog check, it doesn't block the milestone or the next
task ([Testing backlog](../AGENTS.md#testing-backlog)).

UI work that isn't part of a milestone, such as a track's, gets no milestone
PR, so it waits for the next milestone's review
([Accessibility review backlog](../AGENTS.md#accessibility-review-backlog)).
The session that opens its `ui` PR adds an item to the list in the
Accessibility review backlog issue's body, rather than filing a sub-issue:

```markdown
- **<what it added>** (#<PR>)
  - Pages: <the entries and pages that show it>
  - [ ] <a check axe can't prove>
```

Its Pages and Checks are the same kind as a milestone review's. The session
that files the next milestone review moves every item into it, listed with its
own pages and checks, and removes them from the backlog's list.

### UI screenshots

A PR that changes the site (the `ui` label) shows its layout in the dev
template's Screenshots section, at phone (390px), tablet (820px), and desktop
(1440px) widths, taken with Playwright. `npm run build` then
`npm run snapshots <label>` captures the standard pages at all three
([Refinement workflow](styling.md#refinement-workflow)); add any page the PR
changes that it doesn't cover. Screenshots aren't a CI check.

### Link check

Docs are cited by file and heading ([docs/README.md](README.md#headings-and-citations)).
`npm run links` (`scripts/links/`) scans every tracked text file and fails on:

- a citation `docs/<file>.md#<heading>`, `spec/tracks/<file>.md#<heading>`,
  or a version spec's `spec/v<version>/<file>.md#<heading>` whose file or
  heading doesn't exist;
- a relative Markdown link, in a Markdown file, whose target or heading doesn't
  exist;
- a section-number citation (`§` and a number).

Entries, test fixtures, and the lockfile aren't scanned. It runs in the `lane`
job, so docs-only and text-only PRs get it, and in `npm run check`.

### Deploy

`deploy.yml` publishes two builds of the site in one GitHub Pages artifact:

| Site | Built from | Served at |
|---|---|---|
| **Production** | The latest release tag (`v*`, by version order) | The site base, `/ttrpg-library/` |
| **Preview** | `main` | `/ttrpg-library/next/` |

It runs on a push to `main`, on a pushed `v*` tag, and on
`workflow_dispatch`, and every run rebuilds both, so the artifact always holds
the latest tag and the latest `main`. Each build runs from its own checkout
(`production/` and `preview/`), with that checkout's `.nvmrc`, lockfile, code,
and content: install, validate, then `npm run build` for production and
`npm run build:preview` for the preview. A tag's code needs nothing from the
preview, so any tag builds as it did when it was made. The two outputs are
combined into one folder, the preview's under `next/`, and uploaded with
`actions/upload-pages-artifact`, then published by `actions/deploy-pages`.
Permissions are `contents: read`, `pages: write`, and `id-token: write`, in
the concurrency group `pages` without cancelling runs in progress. The Pages
source is GitHub Actions.

**Content waits for the release.** Content merged to `main` shows on the
preview, and on production only once a release tags it.

**The site base** is `SITE_BASE`, read by `lib/site.ts`: `/ttrpg-library/`,
production's, when it's unset or empty. Astro's `base`, the URLs in
`library.json`, and the Open5e document's permalink follow it. A build at any
other base is a **preview**, and `npm run build:preview` builds one at
`/ttrpg-library/next/`, setting the variable from a Node script
(`scripts/build-preview/`). `npm run a11y` and `npm run snapshots` serve the
built site under `SITE_BASE` too, so a preview build is checked with it set as
it was built.

**The preview:** every page of a preview build carries
`<meta name="robots" content="noindex">` and a notice above the header
(`site/src/components/PreviewNotice.astro`) naming it a preview of the next
version. The notice links to the same path under production's base. Once the
page loads, its script asks production for that page through `fetchFresh`
([Fresh data](site.md#fresh-data)), and when production doesn't have it,
points the link at production's Library instead.

### Releases

A release is a tagged point on `main`, and tagging it publishes it: the pushed
tag deploys the release to production ([Deploy](#deploy)). Merges to `main`
publish only to the preview, and content PRs never make a release by
themselves; releases name their content changes in the changelog.

- **Version numbers** take [Semantic Versioning](https://semver.org/)'s
  `MAJOR.MINOR.PATCH` form, read for a site with one user and no outside API:
  - **Minor** (`v1.2.0`): a planned version, built through its milestones.
  - **Patch** (`v1.1.1`): fixes from the Spot Fixes queue, released between
    planned versions. A patch release is made only while `main` holds nothing
    past the last release but Spot Fixes. Every tag is a point on `main`, so
    once the next version's work has merged, a patch tag would publish it
    unfinished; Spot Fixes then ship with the next minor release. Branches
    and the lane check don't change for this.
  - **Major**: kept for a change the owner names, such as opening the site to
    more users or breaking the published entry files for outside readers.
- **Tags** are `v<version>`, on the release PR's squash commit on `main`, each
  with a GitHub release whose notes are its changelog section. `package.json`'s
  `version` is the latest release's.
- **The changelog**, [`CHANGELOG.md`](../CHANGELOG.md), follows
  [Keep a Changelog](https://keepachangelog.com/en/1.1.0/): newest release
  first, one section per release under `## [<version>] - <YYYY-MM-DD>`, with
  only the groups that apply of `Added`, `Changed`, `Deprecated`, `Removed`,
  `Fixed`, and `Security`. Lines are written for someone using the library,
  not copied from commits, and cite their PRs. Each version links to its
  compare view at the bottom of the file.
- **A release PR** is a dev PR titled `release: v<version>`. It sets
  `version` in `package.json` and the lockfile (`npm version <version>
  --no-git-tag-version`), writes the release's changelog section from the PRs
  merged since the last tag (`git log <tag>..main`, one squash commit per PR),
  and dates it the day it merges. Dev PRs don't edit the changelog as they
  go, so parallel sessions never conflict over it. After the merge, the owner
  tags the commit and publishes the GitHub release, and a new "Spot Fixes"
  issue for the version is the active queue if no milestone is open
  ([`spec/roadmap.md`](../spec/roadmap.md#order)).
- **Version names.** Versions are named by their tags. Until v1.1.0, the
  project called its versions v1, v2, and v3. At the v1.1.0 release they were
  renamed to the tag names: v1 is v1.0.0, v2 is v1.1.0, and v3 is v1.2.0.
  Issue and PR titles from before the rename keep the old names (such as
  "spec: v2 close-out"), and the `spec/v2/` folder that
  [`decisions.md`](decisions.md) names is the folder as it was.

### Repository settings

Set by hand by the owner:

- **Visibility:** public.
- **Branch protection on `main`:** require the `validate` check and up-to-date
  branches; require pull requests (no direct pushes, including from routines);
  block force-pushes and deletion. No required approvals: routines open PRs
  under the owner's identity, GitHub blocks self-approval, and the merge is the
  approval.
- **The `github-pages` environment** allows deployments from `main` and from
  `v*` tags, so a pushed release tag can deploy ([Deploy](#deploy)).
- **Merge method:** squash only, with the PR title as the commit message.
  Delete head branches after merge.
- **Labels:** the content issue labels ([generation.md](generation.md#labels)),
  the lane and area labels above, the dev issue labels, and `milestone`
  ([Milestone PRs](#milestone-prs)).

### Dependencies

Dependabot opens grouped, monthly npm and GitHub Actions updates on
`dependabot/` branches. They go through the dev lane with the full checks.

### Review

| Check | CI | Human review |
|---|---|---|
| Envelope and `stats` schemas, unknown keys rejected | Yes | |
| File path, ID, and name uniqueness | Yes | |
| Derived values | Not stored, so nothing to check | |
| Text tokens valid; no literal derived numbers in creature prose | Yes | |
| Formula adjustments (`adjust`, damage `bonus`) | Warning | Confirm each one |
| References resolve; deletions don't orphan refs | Yes | |
| Blocklist | Yes | Edit the blocklist for false positives |
| Site builds | Yes | |
| Balance against guideline targets (custom entries) | | Yes |
| Flavor, tone, originality (custom entries) | | Yes |
| Fidelity to SRD 5.2 (SRD entries) | | Yes |
| Rules legality beyond the checks | | Yes |

Review is driven by comments on the PR ([generation.md](generation.md#revisions));
merging is the only step that publishes.

### Escape hatch

Content lives only under `content/` and `assets/images/`, and
`scripts/build-index/` is the one place the site reads it. If the lanes ever
need separate repositories (outside contributors, a second consumer of the
content), `git filter-repo` can extract those two folders with history, and the
ruleset module would become a versioned package both repos depend on.

## Where the rules live

- `.github/workflows/validate.yml`, `deploy.yml`, and `labeler.yml`;
  `.github/labeler.yml` and `.github/dependabot.yml`.
- `scripts/lane/`, `scripts/links/`, and `scripts/pr-summary/`.
- `.github/PULL_REQUEST_TEMPLATE/` and `.github/ISSUE_TEMPLATE/`.

## Extending

| To change | Touch |
|---|---|
| Which paths are docs-only | `isDocsPath` in `scripts/lane/`, with its test |
| An area label | `.github/labeler.yml`, and the table above |
| A required check | The `validate` job's `needs`, so the single required check still covers it |
