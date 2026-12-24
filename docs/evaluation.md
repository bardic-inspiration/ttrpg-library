# Evaluation

## Purpose

What the `evaluate` skill scores work against in this repo, and where its rounds
go. The steps are the skill's. Audits of the site's page types use the
`ui-review` skill instead.

## Behavior

### Authoring criteria

For forms and editors, unless the owner gives a list:

| Criterion | Asks |
|---|---|
| Data | How well does it express its data, losing nothing? |
| Intuitive | Is it intuitive on desktop and on a phone? Scored as two numbers, desktop/phone. |
| Freedom | Does it give the author creative freedom? |
| Library | Is it positioned to use the library's data? |
| Looks | Does it look good? |

The overall score takes these together and answers three questions. Does it
offer more than a typical tool of its kind? Does it reflect Library 5e's look
and feel? How could it be improved?

### Fixtures and measurements

- Fixtures are library entries, half SRD and half homebrew, from the simplest to
  the most complex by stats size. A script copies them from `content/`.
- A round trip compares values kept, lost, changed, and added.
- Structured share: the share of an entry's content edited through structured
  controls rather than free text.
- Suggestion accuracy counts both exact and within one step.
- A warning is run over every SRD entry of the type.
- Captures are at 390, 820, and 1440px.

### Records

A prototype's rounds are `prototypes/<name>/evals/round-<n>.md` and `.json` on
its branch, with fixture sets in `prototypes/<name>/fixtures/set-<k>/`. A round
on site work is a comment on the plan issue, with its results JSON under
`tests/fixtures/`.

## Where the rules live

- `scripts/evaluate-create/` and `tests/evaluate-create/`: the create forms'
  measuring aids.

## Extending

A new kind of target gets its own criteria table under [Behavior](#behavior).
