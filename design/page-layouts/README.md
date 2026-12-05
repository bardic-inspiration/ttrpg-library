# Page layout redesign prototype

A design-canvas prototype of reworked page layouts, kept on a spike branch for reference. It isn't built into the site. Each `.dc.html` file is one artboard. The files load the canvas runtime (`./support.js`), so they render only in the design canvas, not as standalone pages. `canvas.json` lays the artboards out.

| Artboard | Page type |
|---|---|
| `Main.dc.html` | Library: classes as cards, with a preview panel |
| `Spells.dc.html` | Library: spells as a table, with a preview panel |
| `Wizard.dc.html` | Detail: class |
| `Evoker.dc.html` | Detail: subclass |
| `Dragon.dc.html` | Detail: creature |
| `Fireball.dc.html` | Detail: spell |
| `FlameTongue.dc.html` | Detail: magic item |
| `Dwarf.dc.html` | Detail: species |
| `Conditions.dc.html` | Rules page |
| `Sidebar.dc.html` | The contents sidebar, imported by every artboard |

## Direction from review

- **Visualization by complexity.** Classes, subclasses, and modules get more structure and visualization. Basic gameplay content (creatures, spells, items, species) stays close to the current stat block, with only minor improvements. Avoid per-entry diagrams: they would be costly to make for every entry.
- **Detail page header.** Source and attribution go above the heading. Then the eyebrow, the title, and the subheading, with Add to collection and Copy link in a row below the subheading.
- **Headings** are simple and descriptive, never instructional.
- **Hit die** is text (a subheading or a stat cell), not an icon.
- **Class cards** stay simple: name, hit die subheading, summary, ability strip, and one footer line. The class preview panel has key traits (primary ability, saves, HP, spellcasting, armor, weapons, skills) and a plain features-by-level table.
- **Class progression** uses a level slider over one panel of key numbers and the features gained at that level. No charts. Not every class has spell slots.
- **Subclasses** are full cards. Clicking a card shows its features in the progression panel.
- **Class spell list** is a row of level tabs over a table of that level's spells.
- **Sidebars** share one row style: the name on the left, a key line on the right in the type's accent, and a thin rule between rows. Rules links stay as chips.
- **Links** keep the current site's style: an accent underline in running text, dotted for rules links, and entry rows that underline their name on hover. A homebrew row shows its name in the homebrew color, with a HOMEBREW source line under it.
- **Conditions** is a plain selectable list with the preview panel, not a comparison grid.
- **Higher-level spell text** sits in the light blue "At higher levels" callout.
