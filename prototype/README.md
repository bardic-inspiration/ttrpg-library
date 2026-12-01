# Sourcebook redesign prototype

A clickable prototype of the site redesign that `spec/v1.3.0/` describes. It
lives on this `spike/` branch only: the lane check rejects the prefix, so it
never merges. The spec is the source of truth; the prototype shows what it
means.

A hosted copy is at https://claude.ai/artifact/Fp9euRygPbhjRzbmeTQtJd (private
to the owner until shared).

## What it is

One page (`index.html`) that reads the library's real data: every entry's
rendered markup from the built site, the rules pages' sections, the type
registry, and the phrase book. It restyles the site's own stat-block markup,
so its look carries over to the Astro templates. Export buttons are
placeholders, and the collection lives in the browser's local storage.

## Run it

```bash
npm run build
```

```bash
pip install lxml
```

```bash
python3 prototype/extract.py
```

```bash
node prototype/view.mjs
```

Then open http://localhost:4321/. `extract.py` writes `prototype/data/`
(about 6 MB, ignored by git); rerun it after content changes.
