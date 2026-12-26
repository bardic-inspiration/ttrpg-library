# Create form evaluation aids

Scripts for the `/evaluate` rounds on the create forms. None is an npm script, and `npm test` runs none of them: known bugs make
some fail. Build first with `npm run build`. Browser scripts serve `site/dist` and use Chromium.

| Script | What it does |
|---|---|
| `driver.ts` | Opens a create page and works it as an author would: `openLab()`, then `lab.form('spell')`, `form.fill`, `form.number`, `form.pick`, `form.write` (prose, by keyboard and menus), `form.entry()`. Import it for a new check. |
| `random.ts` | The random edits of a seed, how a failure is shrunk, and what a break in stored text is down to. |
| `random-browser.ts` | 200 random sequences in Chromium, in a creature's trait. |
| `slash-menu.ts` | Every `/` item in every form, put in at five places and taken out six ways. |
| `rebuild.ts` | Two set-1 fixtures per form, made from a blank page and compared with the original. |
| `grid.ts` | Eleven actions in all ten forms. |
| `sweep.ts` | Odd values in every control, then Undo. |
| `probes.ts`, `tools.ts` | One case per bug found by hand, and the header's tools on an unfinished draft. |
| `tasks.ts` | The ten tasks of a first visit, from blank at 1440 and 390px: what each took, then the validator and the rule list on the result. |
| `keyboard.ts` | Tasks 1 and 4 with no pointer, and how many Tabs each step took. |
| `reach.ts` | Every line in ten blank forms and set 1: does one press open its card? |
| `ux-probes.ts` | One check per UI/UX finding a count can show. |
| `walk.ts` | The walker those use: one interaction at a time, each counted. |
| `ux-round.ts` | Puts the UI/UX outputs into `ux-round-<n>.json`; `ROUND` names the round and `COMMIT` the site it ran on. |
| `bugs-round.ts` | Puts lens A's outputs into `bugs-round-<n>.json`; `ROUND` names the round and `COMMIT` the site it ran on. |
| `capture.ts`, `measure-items.ts` | Captures, page heights, and reach. `capture.ts` takes about ten minutes. |
| `rule-coverage.ts` | Lens B: changes one value at a time, tests each rule of `rules.ts`, works the controls, and counts what the library breaks. |
| `start-passes.ts` | The values a control starts with or offers, each by working the control; `rule-coverage.ts` runs them too. |
| `census.ts`, `standards.ts` | Lens C: each kind of value, its standard control, and every place it shows; a kept place counts as approved only when its row says where. `RESULTS` names the round. |
| `duplicates.ts`, `leftovers.ts`, `verdicts.ts`, `twins.ts` | Lens D: copies, typed lists, and unused code, read from the source, a verdict for each pair, and what a reader sees of them. `RESULTS` names the round; `ONLY` runs one probe of `twins.ts`. |
| `census-checks.ts`, `behaviour.ts` | Lens C: census rows worked in the built forms, and each number box, menu, and card given the same keys. |
| `srd-notes.ts` | Opens every SRD entry of each form and counts those with a chip or a Note; `DIST` reads an earlier build, to compare. |

A press of the driver waits a moment, since an add takes the cursor to its new box just after it, and typing sooner loses a key.

The other scripts here are the rule-coverage rounds' own; each says how to run it in its first lines.

The random edits in the editor itself run under vitest. Four at once cover 2,000 sequences in about two minutes; keep each to 250, since
a run holds on to memory:

```text
SEED=1 COUNT=250 OUT=plain-1.json npx vitest run --config tests/evaluate-create/vitest.config.ts random-editor
```

To replay a failure, give its seed: `SEED=<seed> COUNT=1`. `WITHOUT=Shift+Enter` leaves an edit out, so one known bug doesn't hide the
rest. `ALPHABET=odd` types Markdown's own characters. The browser scripts take `ONLY`, `WORKERS`, and `OUT`.
