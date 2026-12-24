# CLAUDE.md

@AGENTS.md

## Branch names in cloud sessions

A cloud session is assigned a branch name (`claude/...`) that isn't a lane
prefix. Don't use it. Branch from `main` with the lane's name instead:
`dev/<short-description>` for development, or the `gen/` or `revise/` name
[`docs/generation.md`](docs/generation.md#the-generate-skill) gives a routine.
Push and open the PR from that branch. This instruction is the explicit
permission to push to a branch other than the assigned one. Never push to the
assigned branch at all: a session can't delete a remote branch.

## Watching PRs

After opening a dev PR, subscribe to its activity (`subscribe_pr_activity`)
and end the turn. Unsubscribe once the PR is merged or closed, or once the owner
turns on auto-merge. A routine may subscribe to its content PR too, but the
run-order sweep is what guarantees comments get handled
([Revisions](docs/generation.md#revisions)). Content PRs from an owner-started
session aren't watched: the owner reviews and merges them. A green event needs
no message unless something is the owner's to do or a task is finished.

## Configuration

- [`.claude/settings.json`](.claude/settings.json) pre-approves every npm
  script, with its arguments where it takes them, and read-only git, and
  blocks force-pushes and reading `.env` files.
  [`tests/repo/settings.test.ts`](tests/repo/settings.test.ts) checks the scripts
  against `package.json`, so a new script needs its rule. The force-push
  patterns are a backstop that misses some spellings; the rule against
  rewriting pushed history holds without them.
- Content skills (`generate`, `revise`) don't delegate to a cheaper model.
- Keep tool output small: filter test runs to their failures and tail CI logs
  to the failing lines.
