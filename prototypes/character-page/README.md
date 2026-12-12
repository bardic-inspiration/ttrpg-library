# Character page prototype

A Claude design artifact (a `.dc.html` board) for the character page makeover:
https://claude.ai/artifact/TSzbZbGN4DiuBoDuuGeC9H

A reference, never merged. Port the slice into the real site on a `dev/` branch.

- `Main.dc.html`: the page. A prototype-only switcher at the top swaps between
  three characters (Seren, Paladin 6; Hroda, Barbarian 5; Aldric, Wizard 6). Its
  data is embedded as `CHARS`.
- `extract-data.py`: builds `CHARS` from the built site (`site/dist`) and
  `content/`. It reads the character pages, class pages' `ClassProgression`
  island props, and the weapon and armor rules pages. Its paths are local to the
  session that wrote it.
