# AGENTS.md

How to work in this repo. [`docs/`](docs/README.md) is a short reference for how
the pieces fit. The code and tests are the source of truth for behavior.
Sessions start with no memory: anything that must outlive a session goes in
the code, a doc, or the PR description, never only in chat.

## Two modes

**Content** (`content/`, `assets/images/`): entries and art. Routines open these
on `gen/` and `revise/` branches through the `generate` and `revise` skills.
Hand-made entries go on `manual/` branches. Content PRs touch only content
paths (CI enforces this), and `npm run validate` passes before every push.

**Dev** (everything else): site, ruleset, scripts, CI, docs, skills. Work on a
`dev/<short-description>` branch.

## Dev workflow

1. Start from what the owner gave you: a prompt, a prototype, a spike branch, or
   an issue. An issue is optional.
2. Branch from `main`. A prototype (a Claude artifact or a `spike/` branch) is a
   reference, never merged: `spike/` branches fail CI by design. Port the slice
   into the real site on a `dev/` branch, reusing its components, tokens, and
   schema, and add tests.
3. Build it, with tests for new behavior and a failing test first for bug fixes.
4. Run `npm run check`, `npm test`, `npm run validate`, and `npm run build`.
   While iterating, run only the affected tests. A docs-only change needs only
   `npm run links`; CI skips the full checks for it. Don't run `npm run a11y`:
   it runs only for the final review before a release.
5. Open a PR titled `<area>: <summary>` with a short description: what and why,
   any calls you made (also noted in `decisions.md` if non-obvious), and anything that needs the owner's eye. Link an
   issue only if one exists. For visible UI changes, show screenshots at 390,
   820, and 1440px in chat.
6. When CI is green and nothing is flagged for the owner, squash-merge it.
   Otherwise leave it for review. Fix red CI and conflicts on the same branch.

Prefer small, complete changes. A session that grows too large hands off:
commit and push what passes, open a draft PR, and say what remains in its
description.

## Decide, don't ask

Make the reasonable call and note it in the PR. Stop and ask only when the
choice would:

- change the shape of stored data or entry ids,
- affect licensing, the SRD boundary, or the blocklist,
- remove or weaken a test or a check,
- or contradict something in `docs/`.

## Docs and the decision log

- **`docs/`** says what things are and what they're used for. It is the
  contract. It never records a rename, a copy or styling choice, a preference,
  or a rule about a word. Update a doc only when a change makes it wrong.
- **`decisions.md`** is a scratch notepad, not a contract. When you make a
  non-obvious call, append a line: what you chose and why. Entries may go stale,
  and `docs/` wins wherever they disagree. Nothing in it is enforced by a test
  or a check.
- **At each release,** summarize the log into a short "thinking behind this
  build" overview in `CHANGELOG.md`, then clear the log for the next version.
  The cleared entries stay in git history.

## Never

- Push to `main`, or rewrite pushed history (merge `main` in to catch up).
- Skip, disable, or weaken a test or check to get green.
- Write a value the ruleset derives. Write inputs, use tokens in prose, and use
  `adjust` only for a deliberate deviation.
- Change an entry's `id` or move its file.
- Reuse SRD names or proper nouns in custom entries, or write non-SRD rules text.
- Use shell syntax or Unix-only commands in npm scripts. The build runs on Linux
  and Windows.
- Name versions in code, comments, or test names.
- Add a test or check that enforces a copy, naming, or styling choice. Tests
  cover behavior and real invariants only.

## Content rules

- Generate and revise content only through the `generate` and `revise` skills,
  and follow them exactly.
- Routines take only `request`, `import`, and `revise` issues.
- Run `npm run validate` and the self-review in `docs/generation.md` before
  every push.
- Mark review replies with `<!-- routine:handled -->`.

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` |
| Validate entries | `npm run validate` |
| Build index and site | `npm run build` |
| Types, `astro check`, Stylelint, links | `npm run check` |
| Unit tests | `npm test` (one file: `npm test -- <path>`) |
| Accessibility on the built site (release review only) | `npm run a11y` |
| Run locally | `npm run dev` |
