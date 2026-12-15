// Copies the entries named in pick.json into <type>.json, with the display
// names of every ref they hold, and inlines each type's fixtures into its
// form between the "fixtures:begin" and "fixtures:end" markers (a canvas
// artboard can't fetch a sibling file). Run from the repo root:
//   node prototypes/create-forms/fixtures/build.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '../../..');
const ruleset = 'dnd-5e-2024';
const forms = { creature: 'Main.dc.html', spell: 'Spell.dc.html', item: 'Item.dc.html' };
const pick = JSON.parse(fs.readFileSync(path.join(here, 'pick.json'), 'utf8'));

// type/id -> name, from entries, rules primitives and equipment groups.
const names = {};
const scan = (dir, type) => {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { scan(p, f); continue; }
    if (!f.endsWith('.json')) continue;
    const d = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (Array.isArray(d)) d.forEach((g) => g.id && g.name && (names[(type || 'equipment') + '/' + g.id] = g.name));
    else if (d.id && d.name) names[(d.type || type) + '/' + d.id] = d.name;
  }
};
scan(path.join(root, 'content', ruleset));
scan(path.join(root, 'rulesets', ruleset, 'rules'));

const refsIn = (o, out) => {
  if (typeof o === 'string') for (const m of o.matchAll(/\{ref:([a-z-]+\/[a-z0-9-]+)/g)) out.add(m[1]);
  else if (Array.isArray(o)) o.forEach((x) => refsIn(x, out));
  else if (o && typeof o === 'object') {
    if (typeof o.ref === 'string') out.add(o.ref.split('#')[0]);
    Object.values(o).forEach((x) => refsIn(x, out));
  }
  return out;
};

for (const [type, ids] of Object.entries(pick)) {
  const fixtures = Object.entries(ids).map(([id, tag]) => {
    const entry = JSON.parse(fs.readFileSync(path.join(root, 'content', ruleset, type, id + '.json'), 'utf8'));
    return { tag, entry };
  });
  const refNames = {};
  [...refsIn(fixtures.map((f) => f.entry), new Set())].sort().forEach((r) => { refNames[r] = names[r] || null; });
  const data = { fixtures, refNames };
  fs.writeFileSync(path.join(here, type + '.json'), JSON.stringify(data, null, 2) + '\n');

  const file = path.join(here, '..', 'mockup', forms[type]);
  const src = fs.readFileSync(file, 'utf8');
  const block = '// fixtures:begin\nconst FIXTURES = ' + JSON.stringify(fixtures) + ';\nconst REF_NAMES = ' + JSON.stringify(refNames) + ';\n// fixtures:end';
  const re = /\/\/ fixtures:begin[\s\S]*?\/\/ fixtures:end/;
  if (!re.test(src)) throw new Error(forms[type] + ' has no fixtures markers');
  // The canvas reads the script from a single-quoted data attribute only for props; the script body is plain text, but a
  // literal "</script" inside it would end the element.
  if (block.includes('</script')) throw new Error('fixture text holds </script');
  fs.writeFileSync(file, src.replace(re, () => block));
  const missing = Object.entries(refNames).filter(([, n]) => !n).map(([r]) => r);
  console.log(type + ': ' + fixtures.length + ' fixtures, ' + Object.keys(refNames).length + ' refs' + (missing.length ? ', unnamed: ' + missing.join(' ') : ''));
}
