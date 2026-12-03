# CLAUDE.md

[`AGENTS.md`](AGENTS.md) is the working guide for any agent, and holds the
rules every Claude session follows:

@AGENTS.md

What follows is specific to Claude Code.

## Branch names in cloud sessions

A cloud session is assigned a branch name (`claude/...`) that isn't a lane
prefix. It would land in the dev lane, but don't use it. Branch from `main`
with the lane's name instead: `dev/<short-description>` for development, or
the `gen/` or `revise/` name
[`docs/generation.md`](docs/generation.md#the-generate-skill) gives a routine. Push and open the PR from that branch. This instruction is the
explicit permission to push to a branch other than the assigned one. Never
push to the assigned branch at all: a session can't delete a remote branch.

## Watching PRs

After opening a dev PR, subscribe to its activity (`subscribe_pr_activity`)
and end the turn; fix CI failures, conflicts, and review comments as they
arrive. Unsubscribe once the PR is merged or closed. A routine may subscribe
to its content PR too, but the run-order sweep is what guarantees comments get
handled ([Revisions](docs/generation.md#revisions)).

Every subscribed event is a turn, so watch only what may need work:

- **Content PRs from an owner-started session** (an SRD batch, a link
  pass) aren't watched. The owner reviews and merges them, and says when the
  next step can start.
- **Once the owner turns on auto-merge**, unsubscribe; GitHub merges the PR
  when CI passes. Subscribe again only if asked to see it to green.
- **A green event needs no message.** Reply to the owner only when something
  is theirs to do or a task is finished.

Keep tool output small: filter test runs to their failures, read GitHub
items with field filters or `minimal_output`, and tail CI logs to the
failing lines. Send broad searches across many files to an `Explore`
subagent, so only its conclusion enters the session's context
([`AGENTS.md`](AGENTS.md) "Dev workflow", "Keep the context small").

## Sub-issues

Attach a task issue to its milestone, "Spot Fixes", or track issue ([the roadmap's active queue](spec/roadmap.md#active-queue)) with `sub_issue_write` (`add`),
then move it into place with `reprioritize` ([`AGENTS.md`](AGENTS.md) "Dev
Queue"). Read progress and order with `issue_read` (`get_sub_issues`), and
find a task's parent with `get_parent`.

## Orchestration

An orchestrator ([`docs/orchestration.md`](docs/orchestration.md)) never
pushes, so the branch rules above bind only its workers. Each worker watches
its own PR, as "Watching PRs" says, and merges it when it is ready ([Ready to merge](docs/orchestration.md#ready-to-merge)); the orchestrator doesn't subscribe to
worker PRs, since a PR's events reach only one session. The model and effort
for each role in [Roles](docs/orchestration.md#roles) are the standing
instructions for `create_session`.

## Configuration and skills

- [`.claude/settings.json`](.claude/settings.json) pre-approves every npm
  script, with its arguments where it takes them, and read-only git, and
  blocks force-pushes and reading `.env` files.
  [`tests/settings.test.ts`](tests/settings.test.ts) checks the scripts
  against `package.json`, so a new script needs its rule.
- The force-push block denies a `git push` with `--force` (any
  `--force-...` variant too) or `-f` anywhere in its arguments, `-fu`
  included, and one with a `+<refspec>`. A rule's `*` matches any text,
  spaces included, and each command of a compound line is checked on its
  own. The patterns don't match other spellings, such as a combined flag
  with `f` after its first letter (`-uf`), an option before `push`
  (`git -C <dir> push -f`), `--mirror`, or a push run from a script or an
  alias. The block is a backstop: the rule against rewriting pushed
  history ([`AGENTS.md`](AGENTS.md) "Rules") holds without it.
- [`.claude/hooks/session-start.sh`](.claude/hooks/session-start.sh)
  installs dependencies when a cloud session starts.
- [`srd-import`](.claude/archive/srd-import/SKILL.md), the SRD import's
  session workflow, is archived in `.claude/archive/` for the record, since
  the import is done. An archived skill doesn't load.
- [`ask-me`](.claude/skills/ask-me/SKILL.md) interviews the user when a goal
  is still fuzzy. [`grill-me`](.claude/skills/grill-me/SKILL.md)
  stress-tests a plan before it's built.
- [`ui-review`](.claude/skills/ui-review/SKILL.md) audits page types on the
  built site, scores each component against five criteria, and files one
  `ui` issue per page type for the owner to direct
  ([Refinement workflow](docs/styling.md#refinement-workflow)).
