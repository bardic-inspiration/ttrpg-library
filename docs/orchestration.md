# Orchestration

An orchestrator is a Claude Code cloud session that works the dev queue by
spawning one worker session per issue. It follows rules and interprets
nothing. Its workers do what any dev session does: read the issue and the
spec, decide, build, and open the PR ([`AGENTS.md`](../AGENTS.md#dev-workflow)
"Dev workflow"). This file holds the prompts, the model for each role, and the
run order. `AGENTS.md` is the source of truth for the queue
([Dev Queue](../AGENTS.md#dev-queue)), and the
[roadmap](../spec/roadmap.md#order) for its order; where this file and `AGENTS.md`
disagree, `AGENTS.md` wins and this file is fixed.

The prompts are short on purpose. They tell the session to follow this file,
which it reads from `main`, so a change to how orchestration works lands
through a reviewed PR here.

## Scope

The orchestrator works only the dev lane ([Work lanes](workflow.md#work-lanes)).
The content lane stays with the routines ([Routines](routines.md)); the
orchestrator takes no `request`, `import`, or `revise` issue.

**It may:** read issues, PRs, and the Areas table of the open version spec;
comment on an issue to claim it; close a milestone's tracking issue once
every sub-issue is closed; spawn, message, resume, and archive worker sessions; squash-merge a worker's open PR that is ready to merge (a fallback for a
worker that didn't); and schedule its next check-in.

**It never:** edits or commits a file, pushes, opens or comments on a PR,
merges a PR that isn't ready to merge ([Ready to merge](#ready-to-merge)), files or places an issue, answers an open question, or decides what an issue
or the spec means. A step that needs any of these goes to a worker or to the
owner.

## Roles

| Role | Model | Effort | Does |
|---|---|---|---|
| Orchestrator | `sonnet` | `medium` | The [Run order](#run-order) |
| Worker | `opus` | `high` | One task issue, through to an open PR |
| Planning worker | `opus` | `high` | One spec area, into a milestone issue and its task sub-issues |

Models are named by family, so a role takes the latest model of its family.
These are the standing instructions for `create_session`'s `model` and
`effort`. The orchestrator's own model and effort are set by whoever starts
it.

### State

Sessions share no memory, so the orchestrator keeps no state of its own. Each
claim is a comment on an issue, ending with a marker that names the session:

```text
<!-- orchestrator:claim role=worker session=<session id> -->
```

A task's claim goes on the task issue. A planning worker's claim goes on the
design issue the version spec's Areas table names for the area, with
`area=<file>` added to the marker. The latest claim on an issue is the live
one. A fresh orchestrator rebuilds everything from these claims, the queue,
and the open PRs.

## Orchestrator prompt

```text
Orchestrate the dev queue for this repository. Read docs/orchestration.md on main and follow its "Run order" section exactly, step by step. Edit no files, push nothing, and decide nothing an issue or the spec leaves open: that is a worker's or the owner's. If a step fails in a way you can't recover from, stop and report which step and why. End each run with a short report: workers spawned, workers resumed, PRs merged, PRs open and not yet mergeable, questions for the owner, and steps skipped.
```

## Worker prompt

```text
Work issue #<n> in this repository. Follow AGENTS.md "Dev workflow" from step 1 through to the open PR, and CLAUDE.md, including "Watching PRs". This session does only #<n>. An orchestrator spawned you, but you interpret the issue and the spec, decide, and build, as any dev session does. Own the PR through to the merge: when it has a merge conflict, merge main into the branch, resolve the conflict, run the checks, and push, with no rebase; when docs/orchestration.md "Ready to merge" holds, squash-merge it yourself and unsubscribe. If your context is filling before the PR is ready, hand off as AGENTS.md "Dev workflow" says rather than compacting. When the PR is open, or you stop, end your turn with this report and nothing after it:

Issue: #<n>
PR: <link, or none>
Status: opened | handoff | blocked | failed
Decisions: <one line each, or none>
Open questions: <links to the spec PRs or issue comments that hold them, or none>
```

When the issue is the last open task of the active milestone, the
orchestrator adds this line after the first paragraph:

```text
This is the last open task of #<milestone>: its PR is the milestone PR (docs/workflow.md "Milestone PRs" and "Milestone review").
```

When the worker continues a handoff, the orchestrator adds this line after the
first paragraph:

```text
An earlier session handed this issue off: continue from PR <link> and its branch. Read the PR description for what is done and what remains, merge main into the branch if it has moved, subscribe to the PR, and mark it ready for review once the work is complete.
```

## Planning worker prompt

```text
Plan a milestone for this repository: the area `<file>` in the Areas table of spec/<version>/README.md. Read the area file and AGENTS.md "Tracking work". File the milestone's tracking issue, titled and shaped as the earlier milestone issues are, with its "done when". File its tasks as ordered sub-issues, sized as AGENTS.md "Task size" says: one or two, the first taking the area's hardest cases. Each task states what to do, the spec section it builds, and how to tell it's done. An open question in the area stops the tasks that depend on it: leave those out and list them. Build nothing, push nothing, and move no labels. End your turn with this report and nothing after it:

Milestone: #<n>
Tasks: #<n>, #<n>, ...
Status: planned | blocked | failed
Open questions: <the area's open questions that stop tasks, or none>
```

## Ready to merge

A worker's PR is ready to merge when its CI is green, it has no merge
conflict, every review thread on it is resolved, and no review requests
changes. The worker merges it, squash, as soon as it is ready. The
orchestrator merges it only when it finds a ready PR still open at a check-in.
Neither merges a PR that isn't ready.

## Run order

Every run follows these steps in order, and ends with the report the prompt
names.

### 1. Sync

Read the tracking issues in the [roadmap's order](../spec/roadmap.md#order) and
their sub-issues in order: the open version's milestone issues, its Spot Fixes
issue, and the track issues. The first open one is the active queue
([Active queue](../spec/roadmap.md#active-queue)). Also read the open PRs on
`dev/` branches and the live claims ([State](#state)).

### 2. Workers

For each live claim, read its session (`get_session`, and `list_events` for the
final report):

- **A PR is merged or closed:** archive the session.
- **The session stopped on a usage limit** (its last events say so), whether
  or not it has opened a PR: resume it with `send_message`, telling it to
  continue issue #<n> from where it stopped. Don't archive it, spawn another
  worker, or count the pause as a failure.
- **Status `opened`:** the worker watches its own PR, fixes its conflicts, and
  merges it when it is [ready to merge](#ready-to-merge). A PR that is ready
  and still open at a check-in is one the worker didn't merge: squash-merge it,
  then archive the session. A PR still running CI is left for the next run,
  and one that isn't ready is the worker's to fix. Report a PR that stays red,
  conflicted, or held by a review across two runs.
- **Status `handoff`:** archive the session and spawn a new worker for the
  issue on the [Worker prompt](#worker-prompt) with the handoff line, and a
  new claim. A handoff isn't a failure. An issue handed off twice goes in the
  report for the owner to split ([Task size](../AGENTS.md#task-size)) and gets
  no third worker.
- **Status `blocked`:** put its open questions in the report, and leave the
  claim.
- **Status `failed`, a failed session, or an idle session with no report and
  no PR:** archive it and spawn a new worker for the issue, with a new claim.
  An issue whose worker failed twice goes in the report and gets no third.
- **A planning worker reported `planned`:** nothing to do. Its milestone issue
  is in the roadmap's order, and [Queue](#3-queue) takes it up.

### 3. Queue

- **A milestone issue has sub-issues, all closed, but is open:** close it.
  Spot Fixes and the track issues have no end of their own and are never
  closed.
- **No milestone is open, and the next area in the version spec's Areas table
  has no milestone issue, open or closed:** spawn a planning worker for that
  area, unless it has a live claim. With no area left, the version is ready for
  its close-out: report it.
- **The active milestone has no sub-issues:** spawn a planning worker for its
  area, unless it has a live claim.
- **An open dev issue with no parent:** report it for the owner to place.

### 4. Pick

Take tasks by [Pick](../AGENTS.md#dev-queue), with these limits, until two
workers are running:

- **One task at a time per tracking issue, in order.** A task starts only when
  every task before it in its tracking issue is closed.
- **Skip a task with a live claim** or an open PR.

For each task taken, spawn a worker on the [Worker prompt](#worker-prompt) with
`create_session`, then comment the claim on the issue with the session's
link.

### 5. Check-in

If a worker is running or a dev PR is open, schedule the next run with
`send_later`, 30 minutes out, on the [Orchestrator prompt](#orchestrator-prompt).
Otherwise schedule nothing, and report the queue idle.

## Where the rules live

- [`AGENTS.md`](../AGENTS.md): the queue, the dev workflow, and the rules every
  worker follows.
- [Roadmap](../spec/roadmap.md): the order the queue is worked in.
- [`CLAUDE.md`](../CLAUDE.md): branch names, watching PRs, and sub-issues.
- [Routines](routines.md): the content lane's prompts and run order.
