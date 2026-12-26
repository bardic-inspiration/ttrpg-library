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

### Create form rounds

A round on the create forms scores them through five lenses (issue #925), and
finding IDs such as A-1 point to its combined list. The target is **8, not 10**,
because the lenses pull against each other. Bugs are the exception: every one
that can be fixed is. Elsewhere, when two lenses disagree:

| Pull | Rule |
|---|---|
| One control per value, against a place that needs something else | Share the fields, their order, and how keys behave. The layout may differ where it makes the job faster: damage is rows in an action's card and a small form in text, from the same fields. |
| Less code, against meaning | Merge code that does the same job. Keep two pieces that only look alike, and name them apart. A merge that needs a flag per form is a sign to keep both. |
| Teaching the rules, against a calm page | Prefer, in this order: start with the right value, offer it in one click, warn, explain. A rule adds nothing to the page while it's kept. No panel gains more than one line of help, and no form gains a list of rules or SRD text. |
| A better moment in one form, against one more component | Use a component that exists, or give it a named layout ([Components](site/components.md#reuse-extend-or-create)). A new one must serve at least two forms. |
| A complete fix, against new bugs | Leave out a finding whose fix costs more than it gives, and list it under [Left out](#left-out). |

A case these don't cover goes to the choice that leaves the form simpler to use.

#### Left out

A later round doesn't report these again.

| What | Why |
|---|---|
| B-9: balance chips show on 13.1% of SRD creatures | The library's targets differ from the SRD's on purpose. A chip is advice, and says which way |
| E-12: `@` doesn't offer a creature's own actions | They have no page to link to, and the menu's title says it searches the library |
| E-27: five lines open a link when pressed on a link | Documented: a line's links are links |
| M-15: one table for every form's problem links | The forms differ. Only the part all ten share is merged |
| M-16, M-18 | [Controls kept apart](site/create.md#controls-kept-apart) |
| 12 of lens B's 33 warnings | Each is rare, plain to see on the sheet, or prevented by a better start. They are `ac-gear`, `attack-in-prose`, `recharge-name`, `swarm-size`, `components`, `consumable`, `attune-text`, `reach`, `columns-fall`, `multiclass-training`, `spell-levels`, and `feat-note` |
| Offers read from text: a material's cost, an item's charges and cast spells, bonuses for Rules data, a subclass's spell table; and hints for a weapon's dice and a background's tool | A chip each, on sheets that already have several |
| Reordering for every list | Only where order changes what's printed |

#### Approved controls

Each differs from its kind's standard control on purpose. A later round counts
them as approved exceptions, not as places that fail to follow the standard
(`scripts/evaluate-create/census.ts` marks them).

| Control | Why it stays |
|---|---|
| A class table column's values by level | A column holds any words: a count, "1d6", or "+2" |
| The subclass levels | A set of levels out of 20, on the track the class page prints |
| A class's hit die | One die, never a count |
| A creature's hit dice | The size sets the die and Constitution the bonus, so only the count is the author's |
| A species' height | A least and a most in whole feet, stored as the words they print |
| A spell's Duration and Casting Time lines | Stored as an amount and a unit, which filters and checks read |
| The charges a casting costs | A least and a most, never dice |
| A weapon's mastery | Eight rules primitives, chosen by eye |
| A creature's Initiative proficiency | Reads as the skills' proficiency does |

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
