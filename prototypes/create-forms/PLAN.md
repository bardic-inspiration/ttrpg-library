# Create forms: re-evaluation and plan to 8+

The first pass scored creature 7, spell 6 and magic item 5.5 out of 10. This
document re-scores the forms against 36 real library entries and sets out how
to bring every form to 8 or better on all five criteria:

- **Data**: how well the form expresses its type's data.
- **Intuitive**: on desktop and on a phone.
- **Freedom**: room for the author to make what they want.
- **Library**: how well it uses the library's data.
- **Looks**: whether it looks good.

## Fixtures and measurements

[`fixtures/`](fixtures/) holds 12 entries per type: 6 SRD and 6 homebrew,
from the simplest in the library to the most complex
([`pick.json`](fixtures/pick.json) gives the reason for each).
[`build.mjs`](fixtures/build.mjs) copies them and inlines them into the forms.
Each form's header now has a **Load fixture** menu, and the JSON drawer shows a
**round trip**: what the form writes back compared with the entry, as values
kept, lost, changed, and added by the form.

[`roundtrip.mjs`](fixtures/roundtrip.mjs) runs the same check without a
browser, by running each form's own script in Node. It also compares each
form's suggestion (estimated CR, spell level, rarity) with the entry's real
value. [`roundtrip-baseline.json`](fixtures/roundtrip-baseline.json) is this
pass's result, the baseline for the work below.

| | Creature | Spell | Item |
|---|---|---|---|
| Values kept on the round trip (mean) | 91% | 95% | 86% |
| Fixtures that lose nothing | 2 of 12 | 11 of 12 | 7 of 12 |
| Share of the content that is prose | 68% | 85% | 92% |
| Tokens typed by hand in that prose (`{ref:…}`, `{dc:…}`, `{dmg:…}`) | 55 | 23 | 37 |
| Suggestion matches the real value | CR: 5 of 12 exact, 9 within 1 | Level: 2 of 12 (none for 6) | Rarity: 3 of 12 (none for 7) |

Two further checks:

- **The CR estimate fails on the hardest cases.** Elder Nightlord is CR 22;
  the form estimates 16. Gelatinous Cube is CR 2; the form estimates 1/2.
- **The Low/High chips misfire on real creatures.** Run over all 329 SRD
  creatures, the CR table in the form flags the AC of 64% and the HP of 59%. In
  all, **83% of canonical SRD creatures would get a Low or High chip**, the
  Troll included.

### What the numbers mean

The spell and item scores look high only because most of an entry is one
free-text box that passes through untouched. The forms keep prose; they don't
help write it. Between 68% and 92% of each entry is rules text, and the forms
offer only bare text boxes for it. Authors have to type every `{ref:…}`,
`{dc:…}` and `{dmg:…}` token by hand, and the preview shows them raw: Summon
Dragon's preview reads "{ref:glossary/hit-points}".

What the forms do lose:

- **Creature:** damage riders, `onHit`, `onFailure` and other prose after
  damage, `uses`, `usesInLair`, `lair`, `swarm`, `descriptors`, initiative
  proficiency, `shortName`, spells cast 2/day or 3/day and spell notes, the
  `noComponents` and `includeAttack` flags, telepathy, hover, and gear refs
  (written back as plain text).
- **Spell:** the embedded stat block (Summon Dragon keeps 45%).
- **Item:** rarity variants and per-variant modifiers (+1/+2/+3 Weapon keeps
  36%), embedded stat blocks (Figurine of Wondrous Power keeps 29%), and spell
  refs for spells the placeholder table doesn't know.

The JSON badge still says **Valid** after these losses, so it misleads.

The suggestion tables are placeholders written beside data the library
already has. The creature form's CR table is the balance table from
[`guidelines/creature.md`](../../rulesets/dnd-5e-2024/guidelines/creature.md#balance-targets),
copied into the form. The guideline says "missing one column is fine when
another makes up for it", but the form judges each column alone, hence the 83%.
The spell and item guidelines have balance tables too; the forms use invented
ones instead.

## Re-evaluation

These are the scores after loading real entries. **D** Data, **I** Intuitive
(desktop / phone), **F** Freedom, **L** Library, **V** Looks.

### Creature: 6/10 (was 7)

| Component | D | I | F | L | V | Evidence |
|---|---|---|---|---|---|---|
| Basics, defense, speed, abilities | 8 | 7/6 | 8 | 6 | 7 | Round-trips cleanly, but the CR estimate is unreliable (Elder Nightlord 16 vs 22) and the ability chip suggests INT 6 for a vampire lord. |
| Skills, senses, languages | 7 | 7/7 | 7 | 5 | 7 | Loses telepathy, sense notes and `understood`. |
| Traits and actions | 5 | 6/5 | 5 | 4 | 6 | Loses riders, prose after damage, and uses. Elder Nightlord's 13 traits and actions are collapsed cards that show only names, spread over 4 screens. |
| Legendary actions, spellcasting | 4 | 6/6 | 4 | 5 | 6 | Only at-will and 1/day spells; uses in lair and flags lost. |
| Suggestions | 6 | 6/6 | 7 | 5 | 6 | Flag 83% of SRD creatures. |
| Preview | 8 | 6/6 | – | 6 | 9 | Stays at the top while you edit an action 7 screens down. |
| Fixture load + round trip | 9 | 8/7 | – | 8 | 7 | New. It works and shows what was lost. |

### Spell: 5/10 (was 6)

| Component | D | I | F | L | V | Evidence |
|---|---|---|---|---|---|---|
| Metadata (level through duration) | 9 | 8/8 | 7 | 6 | 8 | Lossless on all 12. |
| Effect and higher-level text | 4 | 5/5 | 8 | 2 | 5 | 85% of the content, a bare text box, tokens typed by hand. |
| Embedded stat blocks | 0 | – | – | – | – | Missing: Summon Dragon keeps 45%. |
| Level suggestion | 3 | 6/6 | 7 | 3 | 7 | Right on 2 of 12; Teleport suggested as level 1. |
| Preview | 5 | 7/7 | – | 4 | 7 | Shows raw tokens; no stat block or spell seal. |

### Magic item: 4.5/10 (was 5.5)

| Component | D | I | F | L | V | Evidence |
|---|---|---|---|---|---|---|
| Basics (category, rarity, attunement) | 6 | 6/6 | 6 | 5 | 7 | No `varies`; rarity variants missing. |
| Effect | 4 | 5/5 | 8 | 2 | 5 | 92% of the content. |
| Modifiers, charges, spells | 6 | 7/7 | 6 | 5 | 7 | Loses per-variant modifiers; a spell ref survives only if the placeholder table knows the spell. |
| Rarity suggestion | 3 | 6/6 | 7 | 3 | 7 | Right on 3 of 12. |
| Preview | 4 | 7/7 | – | 4 | 6 | Shows raw tokens, and "Rarity" as a placeholder. |

## What an 8 means

Every criterion gets a target that can be checked, so the next re-score is
evidence rather than opinion. `roundtrip.mjs` measures the starred ones.

| Criterion | 8 means |
|---|---|
| Data | ★ Every fixture round-trips at 100%. ★ No fixture shows Valid while it loses data. Every schema field of the three types is editable. The preview renders tokens and refs as the site does. |
| Intuitive | Any part of a fixture can be found and edited within 2 interactions from the preview, on desktop and on a 390px phone. The preview follows the part being edited. Nothing needed is more than one scroll away on a phone. |
| Freedom | Every suggestion can be ignored, and no field is locked to a formula. Borrowing, rescaling, forking and comparing work on any draft. Prose has no restrictions beyond the markdown subset. |
| Library | ★ CR estimate exact or within 1 on at least 85% of SRD creatures (scored with each creature left out of the data it's checked against). ★ Chips fire on no more than 15% of SRD creatures. ★ Spell level within 1 on at least 80% of damage spells. ★ Rarity within 1 on at least 85% of items. ★ At least 90% of the tokens in fixture prose are inserted through the editor, not typed. |
| Looks | Uses the design system's tokens, not hard-coded colours. Suggestions use the site's own style. Collapsed cards show their rendered line. Passes the `ui-review` rubric at 8 or better per component. |

## Design direction

Six ideas, each aimed at the gaps above. Together they also answer whether the
forms offer more than a typical stat block builder: the forms should know the
library and the rules, not just the field list.

### 1. Lossless first

Each form covers its type's whole schema, and the JSON badge reads Valid only
when the form loses nothing. The round trip becomes a test gate.

- **Creature:** a damage list with riders and conditions; prose after damage
  (`onHit`, `onFailure`, `onSuccess`, `onFailureOrSuccess`); `attackNote`;
  `uses` and `usesInLair`; `lair`; `swarm`; `descriptors`; initiative
  proficiency; `shortName`; spellcasting at every per-day tier, with notes and
  flags; languages `understood`, telepathy and note; sense and speed notes,
  hover; gear as refs with counts; more than one size.
- **Spell:** embedded stat blocks.
- **Item:** `varies`, rarity variants with per-variant modifiers, `except`
  base items, and embedded stat blocks.
- **Embedded stat blocks** use one editor, shared by spells and items. It's
  the creature form's stat block reduced to the `StatBlock` shape, authored as
  printed.

### 2. A rules-text editor (the centrepiece)

Most of an entry is prose, so the prose editor is where the forms can beat
every other builder. One editor serves every text field.

The author should never need to know how a stat block is written in Markdown,
or the site's conventions for it. Today a table must be typed as a pipe table,
and the preview doesn't render it. Links, live values, lists, run-in headings
and tables must be within arm's reach, without a wall of buttons. Balancing
convention (Data, Library) against freedom and ease (Freedom, Intuitive)
without hurting Looks is the main design effort of this plan, and gets its own
design pass before it's built.

Constraints for that pass:

- **No toolbar wall.** Formatting appears where it's needed: on selection, at
  `@` and `/`, and at the start of an empty line. It is never a permanent row
  of buttons.
- **Convention by default, freedom on request.** The editor writes the house
  style (SRD phrasing, run-in headings, token use) unless the author chooses
  otherwise, and never blocks plain prose.
- **What you see is the card.** Text reads as the detail page renders it:
  tables as tables, lists as lists, tokens as their values. The stored form is
  the markdown subset with tokens, and is never shown unless asked for.
- **Run-in headings, not headings.** Sub-sections are the SRD's run-in
  headings, a bold-italic lead such as "***Using a Higher-Level Spell
  Slot.***", which the markdown subset already allows. The content model
  doesn't change.
- **Tables are edited as grids**, with row and column handles. They are stored
  as the pipe tables the content model allows
  ([Tables in text](../../docs/content-model.md#tables-in-text)).

- **Live token chips.** `{dmg:2d6+str:fire}` shows as "10 (2d6 + 3) Fire
  damage" and recomputes as STR changes; `{dc:con}` shows "DC 15". They render
  through the ruleset's own `tokens.ts`, the code the site uses, never a copy.
- **Insert from the library.** Typing `@` searches the library index
  (conditions, glossary, spells, creatures, equipment) and inserts a
  `{ref:…}`. Typing `/` inserts a damage roll, DC, attack bonus or modifier as
  a token.
- **Rule mentions.** Words that exactly match a condition, equipment or
  glossary name ("Poisoned", "Advantage") are underlined, with one-click
  linking that follows the content model's linking rules (exact names; a
  glossary term at its first mention only).
- **Literal numbers.** Text such as "DC 15" or "7 (2d6)" in creature prose is
  flagged with the validator's own message and a **Convert to token** fix.
- **Phrase skeletons.** Insert SRD-phrased patterns ("*Constitution Saving
  Throw:* {dc:con}, each creature in …. *Failure:* … *Success:* Half
  damage."), so the author fills slots instead of recalling the house style.
- **Structured hints from prose.** Damage the editor reads in spell and item
  prose (dice, type, area, save) feeds the level and rarity suggestions,
  replacing today's regex over raw text.

### 3. Calibrated by the library

- **One balance table.** The guidelines' balance tables move into ruleset data,
  read by the guideline, the generate routine and the forms alike (P3). They
  become standard references that tests check and that are refined over time.
  Later, the owner's playtesting engine ("core") will run stat blocks through
  thousands of simulated encounters, and its results will feed the refinement.
- **The guideline targets drive the chips**; SRD and library distributions
  supply percentiles and neighbours as context.
- **CR as a composite.** Following the guideline ("missing one column is fine
  when another makes up for it"), the form estimates a defensive CR from AC
  and HP and an offensive CR from damage per round and attack bonus or DC, and
  averages the two. Chips appear only when that composite disagrees with the
  chosen CR, so a high AC with low HP is no longer flagged.
- **Percentiles for context.** Each number shows where it sits among library
  creatures of that CR, as a small dot strip ("HP 94: 30th percentile at CR
  5"). This informs without nagging.
- **Neighbours.** A strip of the 3 nearest library entries (by type and CR, or
  by level and school for spells, or by category and rarity for items), with
  the differences highlighted. Click one to compare it side by side or borrow
  from it. This is the "very high effort" path from the handoff, and the
  feature a generic builder can't offer.
- **Real levels.** The rarity suggestion reads a linked spell's level from the
  library index instead of the 11-spell placeholder table.
- **Profiles from data.** Type profiles (ability shape, typical attacks,
  senses, immunities) are computed at build time from the library's creatures
  of that type, not hand-written. That fixes INT 6 for vampires and Slam for
  beasts.

### 4. Editing led by the preview

- The preview uses the real detail templates (spell seal, rarity colour,
  tokens rendered).
- **Desktop:** clicking any preview line jumps to its field. While a field is
  being edited, the preview scrolls to and highlights that line.
- **Phone:** the preview is the default view. Tapping a line opens a bottom
  sheet that edits that part. This replaces a nine-screen form with "read the
  stat block, tap what you want to change".
- A section rail (a sticky column on desktop, a chip row on a phone) with
  problem counts.
- Collapsed action cards show their rendered line ("*Rend.* Melee Attack
  Roll: +7, reach 10 ft. Hit: 11 (2d6 + 4) Slashing damage."), not just the
  name.
- A sticky phone bar with Form/Preview, the problem count, and Save. Undo and
  redo.

### 5. Tools for freedom

- **Parts bin.** The Reference drawer becomes a search over every library
  entry: open one's stat block and take any trait, action or spell list into
  the draft. Borrowing from SRD entries into custom ones is a licensing
  question (below).
- **Rescale.** Move a draft to another CR. HP, damage, ability scores and DCs
  move along the calibrated curve, and anything the author locked stays put.
- **Fork and compare.** Keep variants of a draft (a CR 5 and a CR 7 version)
  and compare them, or a draft against a neighbour, side by side.
- **Locks.** Lock any field so Auto-fill, Rescale and suggestions never touch
  it.
- **Archetype starts.** Start from a cluster of similar library creatures
  ("skirmisher beast", "caster humanoid"), computed from the data, not
  hand-written.

### 6. The Library 5e look

- Use the design system's `tokens.json`, already installed in the canvas,
  instead of hard-coded colours. Use the site's Dialog, Popover and Segmented
  components in the port.
- Restyle suggestion chips with the site's own tokens: a type-accent outline
  with a tinted background, not the foreign dashed slate.
- Show the rendered line as the collapsed state of every repeating item.

## Phases

Each phase ends with `roundtrip.mjs`, fresh screenshots at 390, 820 and 1440px,
and a re-score against the table above.

| Phase | Work | Where | Moves | Exit |
|---|---|---|---|---|
| 0 | Fixtures, round trip, baseline (this pass) | Spike | – | Done |
| 1 | Lossless forms; honest Valid badge; preview renders tokens (stand-in renderer) | Spike | Data → 8 to 9 | 100% round trip on all 36 |
| 2 | Rules-text editor: chips, `@` refs, `/` tokens, mention linking, literal-number fix, skeletons | Spike for the interaction, port for the real `tokens.ts` | Data, Library, Freedom | At least 90% of fixture tokens insertable; Summon Dragon and Elder Nightlord re-authorable in the editor |
| 3 | Calibration: one balance table, composite CR, percentiles, neighbours, data-built profiles | Port: needs the ruleset code and the build-time library index | Library → 8 to 9 | The Library thresholds above |
| 4 | Preview-led editing: click to field, scroll sync, phone bottom sheets, section rail, rendered cards | Spike, then port | Intuitive → 8 to 9, Looks | Every fixture part within 2 interactions at 390 and 1440px |
| 5 | Parts bin, Rescale, fork and compare, locks, archetype starts | Port | Freedom → 8 to 9 | Each tool works on all 12 creature fixtures |
| 6 | Visual pass with design system tokens and site components; `ui-review` run | Port | Looks → 8 to 9 | `ui-review` 8+ per component |

The canvas can show interactions but can't run the ruleset's code (`derive.ts`,
`tokens.ts`, `checks.ts`) or the library index. So phases 1, 2 and 4 are
designed on the spike, and phases 3, 5 and 6 are built in the port. The
fixtures and the round trip move into the port as tests: a form that loses data
from any fixture fails CI (P2, P8).

Expected scores once all phases are done:

| | D | I | F | L | V | Overall |
|---|---|---|---|---|---|---|
| Creature | 9 | 8 | 9 | 9 | 8 | 8.5 |
| Spell | 9 | 8 | 8 | 8 | 8 | 8 |
| Item | 9 | 8 | 8 | 8 | 8 | 8 |

## Decisions

Settled by the owner on this plan:

1. **One balance table.** Yes: the guidelines' balance tables move into
   ruleset data, as standard references to test and refine. A playtesting
   engine ("core") will later calibrate them by simulation.
2. **The guideline targets drive the chips**, with SRD and library data as
   context.
3. **Borrowing SRD parts into custom entries is allowed.** The library extends
   the SRD, and the rules in
   [SRD and custom entries](../../docs/content-model.md#srd-and-custom-entries)
   and the [Blocklist](../../docs/licensing.md#blocklist) still apply:
   - **Referencing SRD content is fine.** A custom entry may mention or link an
     SRD entry by its SRD name: a Zombie, a Bandit, a Blue Dragon, Fireball. In
     the editor, `@` offers SRD entries like any other, and an SRD name not in
     the library is written as a plain string spelled as the SRD spells it
     ([creature guideline](../../rulesets/dnd-5e-2024/guidelines/creature.md#dependencies-and-srd-references)).
   - **What stays out:** a custom entry's own name can't be an SRD entry's
     exact name ("Fire Zombie" is fine, "Zombie" isn't), and its text can't hold
     an SRD proper noun (a specific person, place or thing the SRD names) or
     any non-SRD intellectual property (the blocklist: "Beholder", "Mind
     Flayer", named characters, settings). A borrowed part is checked the same
     way: its text comes along, a proper noun in it doesn't.
   - **The editor checks as you type.** It runs the blocklist and the
     SRD-name rule live, with the validator's own messages, so the author
     learns of a problem in the field rather than in CI.
4. **App-made entries get `meta.source.kind: "user"`.** Until profiles exist,
   `author` is a placeholder. Profiles will replace it with the user's
   username, and once submittal and publishing exist, that unique username
   becomes the `source` of those entries in the public library.
