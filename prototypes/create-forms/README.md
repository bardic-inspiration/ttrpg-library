# Create forms: prototype handoff

A clickable mockup of the in-app authoring ("Create") forms planned in #370,
for creatures, spells and magic items. It is a reference for porting into the
site on a `dev/` branch, not code to merge: this branch is a `spike/` branch
and fails CI by design.

- Live mockup (Claude design canvas): https://claude.ai/artifact/UegDa8pRrQe2kxQ3cuazme
- Source: [`mockup/`](mockup/). Each `.dc.html` file is one artboard; the forms
  hold their logic in the `class Component` script at the end of the file.

| File | What it is |
|---|---|
| `Main.dc.html` | Creature form |
| `Spell.dc.html` | Spell form |
| `Item.dc.html` | Magic item form |
| `Pick.dc.html` | Popover choice, used in place of `<select>` |
| `Num.dc.html` | Scrubbable number field |
| `Range.dc.html` | Slider with ticks and suggestion markers |
| `canvas.json` | The canvas layout |

Library integration is a stub. Each form builds an entry (`entry()`) and lists
its problems (`problems()`); the JSON drawer shows both. Entries built from all
three forms were checked against `schemas/envelope.schema.json` and the type
schemas.

## Fixtures and the round trip

[`fixtures/`](fixtures/) holds 12 library entries per type (6 SRD, 6
homebrew, simple to complex), chosen in [`pick.json`](fixtures/pick.json).
Each form's **Load fixture** menu loads one, and the JSON drawer then shows
what the form writes back compared with the entry: values kept, lost, changed,
and added by the form.

- `node prototypes/create-forms/fixtures/build.mjs` copies the entries, with
  their refs' names, and inlines them into the forms between the
  `fixtures:begin` and `fixtures:end` markers.
- `node prototypes/create-forms/fixtures/roundtrip.mjs [--detail]` runs the
  round trip and the suggestion checks in Node for all 36.
  [`roundtrip-baseline.json`](fixtures/roundtrip-baseline.json) is the
  baseline.

[`PLAN.md`](PLAN.md) is the re-evaluation against these fixtures and the plan
to bring every form to 8+.

## Who the forms are for

Authors span a range of effort, and these are paths through one form, not
separate modes:

- **Low**: pick a type and a CR, or borrow from a reference entry, then Auto-fill.
- **Low to mid**: enter a few stats and let suggestions fill the rest.
- **Mid to high**: enter a full stat block, and take suggestions for odds and
  ends (skills, resistances, attacks).
- **High**: full manual entry with suggestions turned off.
- **Very high**: full manual entry, compared against other entries.

## Layout

- **Form plus live preview.** The preview is the detail page's stat block or
  card, rendered from the form's state. Editing the detail page in place was
  tried first and dropped: it is illegible on a phone.
- **Under 900px**, a Form/Preview switch shows one pane at a time.
- **Plain forms.** Labels state what a field is. No tips, help text or
  explanatory prose.
- **Header actions**: Suggestions (on/off), Reference (creatures only),
  Auto-fill (creatures only), JSON (with a valid / "N to fix" badge), Save.
- **Drawers**: Reference and JSON open as the site's right-hand Dialog drawer
  (head with Close, scrolling body, raised foot), not native `<dialog>`.
  Escape or a click on the scrim closes the drawer; focus moves to Close when
  it opens and returns to the opener when it closes.

## Field tiers

- **Always on**: required fields (name, summary, size, type, abilities, AC,
  hit dice, speed, languages).
- **On by default, removable**: skills, senses, actions with one attack.
- **Off until added**: traits, bonus actions, reactions, legendary actions,
  spellcasting, vulnerabilities, resistances, immunities, gear. An "Add
  section" row adds them. A section that is off gets no suggestions.

## Suggestions

- Suggestions are values, never prose: a chip such as "AC 13", "12 HD (66 HP)",
  "2d6 (10)", or "STR 17 · DEX 13 …". Clicking one applies it.
- They use one look on all three forms: slate, dashed border.
- **Suggestions off** hides every chip and marker.
- **User values are kept.** Auto-fill fills only fields the user hasn't
  touched. When a user value falls outside the CR's range, the chip is tagged
  "Low" or "High" with the target value ("Low · AC 13"). A value in range gets
  no chip. Only shown when suggestions are on.
- On sliders, a suggested value is a clickable marker above the track (for
  example "Est. 3" on CR, a level on spell level, a rarity on rarity).

### Creatures

- **CR works both ways.** Set a CR, and suggestions and Auto-fill target it.
  Or fill AC and HP (the minimum to estimate from), and the form estimates a
  CR from them, averaged with offense when there are attacks.
- **Profiles narrow, they aren't picked.** Suggestions start from all
  creatures, then narrow by creature type, then by primary ability, then by
  CR. A beast never gets humanoid defaults (weapon attacks, armor). A profile
  supplies ability offsets, an AC note, typical attacks, skills, senses,
  resistances, immunities and alignment.
- **The SRD is the basis.** The CR target table should be calibrated to the
  SRD creatures, which don't change. Homebrew only comes in through Reference,
  where the author borrows from a chosen entry.

### Spells and items

Light suggestions only, no balance scoring:

- **Spell level** is suggested from the first damage roll in the effect text,
  weighed by whether it hits an area.
- **Item rarity** is suggested from the largest modifier bonus (+1 uncommon,
  +2 rare, +3 very rare) or from the level of a spell the item casts.

## Components

The mockup copies these site components (`site/src/components/shared/`);
the port should use the real ones:

| Mockup | Site component | Use |
|---|---|---|
| `Pick.dc.html` | Popover + Floating | Every single choice: size, type, school, unit, damage type, recharge, and add pickers ("Add skill"). Radio options; long lists in columns. A pointer pick or Enter closes it; arrow keys change the choice and leave it open. |
| `Num.dc.html` | NumberField + `lib/shared/scrub.ts` | Every whole number: AC, hit dice, abilities, speeds, reach, range, uses, amounts, cost, charges, DC, bonuses. Drag up or down to scrub; Shift fine, Alt coarse. Touch scrubs only once the box is focused. Fields with a step of 5 scrub in fives. Typed values clamp on blur. |
| `Range.dc.html` | Slider (with markers) | Ordered scales: CR (34 stops, fractions included), spell level (Cantrip–9), rarity (Common–Artifact). |
| Drawer markup in each form | Dialog, `placement="right"` | Reference and JSON. |
| Skill proficiency switch | Segmented | Proficient / Expertise. |

## Creature details

- **Skills**: each skill is a row with its ability, a Proficient/Expertise
  switch, and a bonus field. The bonus defaults to the derived value. Entering
  another value overrides it, and a "Use +N" button returns to the derived
  value. Passive Perception uses the final Perception bonus.
- **Spellcasting** offers all six abilities, rules-typical or not, so a
  homebrew author can try Constitution casting.
- **Actions** are cards with Edit/Done: kind (melee, ranged, save, other),
  ability, reach or range, targets, damage dice and type, recharge. The preview
  writes the attack or save line from these.

## Data mapping

The forms write inputs only; derived values are computed by the ruleset.

- **Skill overrides** are stored as
  `{ "proficiency": "proficient" | "expertise", "adjust": <override − derived> }`,
  which the creature schema already allows.
- **Spellcasting ability** may be any of the six; the schema already accepts
  all six.
- **Spells in items**: a name that matches a known spell is stored as
  `{ "ref": "spell/<slug>" }`; anything else is stored as plain text.
- `meta.source.kind` is `"manual"` and `author` is a placeholder.

## Open questions for the owner

- **The formulas.** Every suggestion value in the mockup is a placeholder: the
  CR targets, the type profiles, the CR estimate, the spell-level and rarity
  rules. Deciding what each formula does, and calibrating the CR table to the
  SRD creatures, is the main work still to do.
- **Source kind.** Should app-made entries get a new `meta.source.kind` (such
  as `"app"`)? That changes stored data, so it is the owner's call.
- **Signed values in number fields.** The skill bonus field shows "2", not
  "+2", because it is a number input.

## Not built

- The remaining entry types.
- Saving into the library, the author handle, and editing an existing entry.
- Reference for spells and items, and comparing an entry against others.
