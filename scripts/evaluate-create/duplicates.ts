// Lens D's measurements (issue #925), not an npm script: what the create forms hold twice, or hold and don't use, read from the source.
//
//   npx jscpd@4 site/src/components/create site/src/lib/create site/src/rulesets/dnd-5e-2024/forms site/src/components/shared/RulesTextEditor.tsx \
//     --min-tokens 60 --min-lines 6 --max-lines 5000 --max-size 1mb --reporters json -o snapshots/evaluate/jscpd
//   npx tsx scripts/evaluate-create/duplicates.ts
//
// writes the exact copies (jscpd's report), the near copies (`nearCopies`), the hand-written lists (`handLists`), and the leftovers
// (`leftovers.ts`) to RESULTS, with the verdicts (`verdicts.ts`), the pairs that have none, and the results of `twins.ts` (PROBES) and
// `duplicates.eval.ts` (WORDS). The round's judgments in that file (`judged`: scores, findings, goals) stay as they are.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { measureLeftovers } from './leftovers.ts';
import { unjudged, VERDICTS } from './verdicts.ts';

const SRC = 'site/src';
const FORMS = `${SRC}/rulesets/dnd-5e-2024/forms`;
/** The create folders, and the editor every rules text mounts. */
const FOLDERS = [`${SRC}/components/create`, `${SRC}/lib/create`, FORMS];
const EDITOR = `${SRC}/components/shared/RulesTextEditor.tsx`;

const walk = (root: string, dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(root, `${dir}/${e.name}`) : [`${dir}/${e.name}`]));

/** Every source file of the create forms, by its path in the repo. */
export const createSources = (root: string): string[] => [...FOLDERS.flatMap((dir) => walk(root, dir)), EDITOR].filter((file) => /\.(tsx?|css)$/.test(file)).sort();

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const short = (file: string) => file.replace(`${FORMS}/`, 'forms/').replace(`${SRC}/components/create/`, 'create/').replace(`${SRC}/`, '');
const lineOf = (source: ts.SourceFile, node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
const endOf = (source: ts.SourceFile, node: ts.Node) => source.getLineAndCharacterOfPosition(node.getEnd()).line + 1;

// --- Exact copies

export interface Copy {
  lines: number;
  tokens: number;
  a: string;
  b: string;
  /** Both sides are files of the forms folder. */
  betweenForms: boolean;
}

interface JscpdReport {
  duplicates: { lines: number; tokens: number; firstFile: JscpdSide; secondFile: JscpdSide }[];
  statistics: { total: { sources: number; lines: number; clones: number; duplicatedLines: number; percentage: number } };
}
interface JscpdSide {
  name: string;
  start: number;
  end: number;
}

/** jscpd's report, its pairs largest first. */
export function exactCopies(report: JscpdReport) {
  const at = ({ name, start, end }: JscpdSide) => `${short(name.slice(name.indexOf(SRC)))}:${start}-${end}`;
  const copies = report.duplicates
    .map(({ lines, tokens, firstFile, secondFile }): Copy => ({ lines, tokens, a: at(firstFile), b: at(secondFile), betweenForms: [firstFile, secondFile].every((side) => side.name.includes(FORMS)) }))
    .sort((x, y) => y.lines - x.lines || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  const { sources, lines, clones, duplicatedLines, percentage } = report.statistics.total;
  return { files: sources, lines, copies: clones, duplicatedLines, percentage, betweenFormsOf10: copies.filter((c) => c.betweenForms && c.lines >= 10).length, pairs: copies };
}

// --- Near copies

interface Unit {
  file: string;
  name: string;
  from: number;
  to: number;
  size: number;
  shape: Map<string, number>;
}

/** Tokens to a shingle, and the least tokens a function needs to be worth comparing. */
const SHINGLE = 6;
const LEAST = 45;

/** A function's tokens with its names and literals blanked, so two that differ only in what they call things have one shape. */
function shapeOf(source: ts.SourceFile, node: ts.Node): { size: number; shape: Map<string, number> } {
  const tokens: string[] = [];
  const visit = (at: ts.Node): void => {
    if (at.getChildCount(source) === 0) {
      const text = at.getText(source);
      if (text === '') return;
      tokens.push(ts.isIdentifier(at) ? 'id' : ts.isLiteralExpression(at) || ts.isJsxText(at) ? 'lit' : text);
      return;
    }
    if (ts.isTypeNode(at)) return void tokens.push('type');
    at.getChildren(source).forEach(visit);
  };
  visit(node);
  const shape = new Map<string, number>();
  for (let i = 0; i + SHINGLE <= tokens.length; i++) {
    const key = tokens.slice(i, i + SHINGLE).join(' ');
    shape.set(key, (shape.get(key) ?? 0) + 1);
  }
  return { size: tokens.length, shape };
}

/** Every named function of a file, nested ones too. */
export function unitsIn(file: string, text: string): Unit[] {
  const source = parse(file, text);
  const units: Unit[] = [];
  const visit = (node: ts.Node): void => {
    const named =
      ts.isFunctionDeclaration(node) && node.name && node.body
        ? node.name.text
        : ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
          ? node.name.text
          : undefined;
    if (named) {
      const { size, shape } = shapeOf(source, node);
      if (size >= LEAST) units.push({ file: short(file), name: named, from: lineOf(source, node), to: endOf(source, node), size, shape });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return units;
}

/** The share of two shapes that is common to both, 0 to 1. */
export function likeness(a: Unit, b: Unit): number {
  let common = 0;
  let total = 0;
  for (const key of new Set([...a.shape.keys(), ...b.shape.keys()])) {
    const [x, y] = [a.shape.get(key) ?? 0, b.shape.get(key) ?? 0];
    common += Math.min(x, y);
    total += Math.max(x, y);
  }
  return total === 0 ? 0 : common / total;
}

/** Functions of the same shape in groups, each member at least `least` like another of its group. */
export function nearCopies(units: readonly Unit[], least = 0.7) {
  const parent = units.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  const best = new Map<number, number>();
  units.forEach((a, i) =>
    units.slice(i + 1).forEach((b, k) => {
      const j = i + 1 + k;
      if (Math.min(a.size, b.size) / Math.max(a.size, b.size) < least) return;
      // One holds the other: a helper inside a component.
      if (a.file === b.file && a.from <= b.to && b.from <= a.to) return;
      const like = likeness(a, b);
      if (like < least) return;
      parent[root(j)] = root(i);
      for (const at of [i, j]) best.set(at, Math.max(best.get(at) ?? 0, like));
    }),
  );
  const groups = Map.groupBy([...best.keys()], root);
  return [...groups.values()]
    .map((members) => members.map((i) => ({ at: `${units[i]!.file}:${units[i]!.from}-${units[i]!.to}`, name: units[i]!.name, tokens: units[i]!.size, likeness: Math.round(best.get(i)! * 100) / 100 })).sort((x, y) => x.at.localeCompare(y.at)))
    .sort((x, y) => y.reduce((n, m) => n + m.tokens, 0) - x.reduce((n, m) => n + m.tokens, 0));
}

/** The names declared in more than one file: a function, component, constant, or type of the same name. */
export function sameNames(files: readonly { file: string; text: string }[]): Record<string, string[]> {
  const at = new Map<string, string[]>();
  for (const { file, text } of files) {
    const source = parse(file, text);
    for (const statement of source.statements) {
      const names = ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.flatMap((d) => (ts.isIdentifier(d.name) ? [d.name.text] : []))
        : (ts.isFunctionDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) && statement.name
          ? [statement.name.text]
          : [];
      for (const name of names) at.set(name, [...(at.get(name) ?? []), `${short(file)}:${lineOf(source, statement)}`]);
    }
  }
  return Object.fromEntries([...at].filter(([, places]) => places.length > 1).sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b)));
}

// --- Hand-written lists

/** A list the ruleset holds, and its values. */
export interface Vocabulary {
  name: string;
  values: readonly string[];
  /** The words it gives each value, when it does. */
  words?: Readonly<Record<string, string>>;
}

/** The lists the ruleset's data holds: the phrase book's vocabularies, the tables' lists, the schemas' enums and property lists, and the ids of the rules entries. */
export function vocabularies(root: string): Vocabulary[] {
  const dir = join(root, 'rulesets/dnd-5e-2024');
  const json = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), 'utf8'));
  const out: Vocabulary[] = [];
  const { vocabulary } = json('phrases.json') as { vocabulary: Record<string, Record<string, string>> };
  for (const [name, words] of Object.entries(vocabulary)) out.push({ name: `phrases.json ${name}`, values: Object.keys(words), words });
  for (const [name, value] of Object.entries(json('tables.json') as Record<string, unknown>)) if (Array.isArray(value) && value.every((v) => typeof v === 'string')) out.push({ name: `tables.json ${name}`, values: value });
  for (const file of readdirSync(join(dir, 'schemas'))) {
    const visit = (node: unknown, path: string): void => {
      if (node === null || typeof node !== 'object') return;
      const { enum: values, properties } = node as { enum?: unknown; properties?: Record<string, unknown> };
      if (Array.isArray(values) && values.every((v) => typeof v === 'string')) out.push({ name: `${file} ${path}`, values });
      if (properties && !Array.isArray(properties)) out.push({ name: `${file} ${path} properties`, values: Object.keys(properties) });
      for (const [key, value] of Object.entries(node)) visit(value, path ? `${path}.${key}` : key);
    };
    visit(json(`schemas/${file}`), '');
  }
  for (const type of ['condition', 'mastery-property', 'weapon-property']) {
    const values = readdirSync(join(dir, 'rules', type)).map((file) => basename(file, '.json'));
    out.push({ name: `rules/${type}`, values });
  }
  out.push({ name: 'rules/equipment-groups.json', values: (json('rules/equipment-groups.json') as { id: string }[]).map((g) => g.id) });
  return out;
}

export interface HandList {
  at: string;
  name: string;
  values: string[];
  /** The ruleset's list it repeats: every value it has is in there. */
  repeats: string;
  /** Whether it holds the whole list. */
  whole: boolean;
  /** Words it gives a value that aren't the phrase book's: `value: its words, not the phrase book's`. */
  otherWords: string[];
}

/** The values a literal lists, with their words: an array of strings or of `{ value, label }`, or a record's keys. */
function listed(node: ts.Node): { values: string[]; words: Record<string, string> } | undefined {
  const words: Record<string, string> = {};
  if (ts.isArrayLiteralExpression(node)) {
    const values = node.elements.flatMap((element) => {
      if (ts.isStringLiteral(element)) return [element.text];
      if (!ts.isObjectLiteralExpression(element)) return [];
      const read = new Map(element.properties.flatMap((p) => (ts.isPropertyAssignment(p) && ts.isStringLiteral(p.initializer) ? [[p.name.getText(), p.initializer.text] as const] : [])));
      const value = read.get('value') ?? read.get('id') ?? read.get('ref');
      const word = read.get('name') ?? read.get('label');
      if (value !== undefined && word !== undefined) words[value] = word;
      return value === undefined ? [] : [value];
    });
    return values.length === node.elements.length ? { values, words } : undefined;
  }
  if (ts.isObjectLiteralExpression(node)) {
    const values = node.properties.flatMap((p) => {
      if (!ts.isPropertyAssignment(p) || !ts.isStringLiteral(p.initializer)) return [];
      const value = ts.isStringLiteral(p.name) ? p.name.text : p.name.getText();
      words[value] = p.initializer.text;
      return [value];
    });
    return values.length === node.properties.length ? { values, words } : undefined;
  }
  return undefined;
}

/** The literals of `text` with three values or more that are all in one of the ruleset's lists. */
export function handLists(file: string, text: string, known: readonly Vocabulary[]): HandList[] {
  const source = parse(file, text);
  const out: HandList[] = [];
  const visit = (node: ts.Node, name: string): void => {
    const found = listed(node);
    if (found && found.values.length >= 3) {
      const values = found.values.map((value) => value.replace(/^(?:mastery|weapon)-property\//, ''));
      const holds = known.filter((v) => values.every((value) => v.values.includes(value)));
      // The closest list, and of two alike the one with words.
      const closest = holds.sort((a, b) => a.values.length - b.values.length || Number(Boolean(b.words)) - Number(Boolean(a.words)))[0];
      if (closest) {
        const book = holds.find((v) => v.words);
        out.push({
          at: `${short(file)}:${lineOf(source, node)}`,
          name,
          values,
          repeats: closest.name,
          whole: new Set(values).size === closest.values.length,
          otherWords: Object.entries(found.words).flatMap(([value, said]) => (book && book.words![value] !== said ? [`${value}: ${said}, not ${book.words![value]}`] : [])),
        });
        return;
      }
    }
    const next = ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) ? node.name.text : ts.isFunctionDeclaration(node) && node.name ? node.name.text : name;
    ts.forEachChild(node, (child) => visit(child, next));
  };
  visit(source, '');
  return out;
}

// --- Rules read by pattern

/** What tells a pattern apart, by what it reads. */
const READS: readonly [string, RegExp][] = [
  ['dice', /\\d[+*]?\)?d\(|\\d\+?d\\d|d\(4\|6|\\d\*d\(/],
  ['DC', /DC\\s|DC /],
  ['recharge or uses', /daily|\/day|-6\)|recharge/i],
  ['a ref', /ref:|\\\/\[a-z0-9|\/\[a-z0-9-\]/],
];

/** The regular expressions of a file that read a rules value from text. */
export function patternsIn(file: string, text: string): { at: string; reads: string; pattern: string }[] {
  const source = parse(file, text);
  const out: { at: string; reads: string; pattern: string }[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isRegularExpressionLiteral(node)) {
      const reads = READS.find(([, sign]) => sign.test(node.text))?.[0];
      if (reads) out.push({ at: `${short(file)}:${lineOf(source, node)}`, reads, pattern: node.text });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

export function measure(root: string, jscpd: JscpdReport) {
  const code = createSources(root).filter((file) => !file.endsWith('.css')).map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }));
  const known = vocabularies(root);
  const ruleset = readdirSync(join(root, 'rulesets/dnd-5e-2024')).filter((f) => f.endsWith('.ts')).map((f) => `rulesets/dnd-5e-2024/${f}`);
  return {
    exact: exactCopies(jscpd),
    near: nearCopies(code.flatMap(({ file, text }) => unitsIn(file, text))),
    sameNames: sameNames(code),
    lists: code.flatMap(({ file, text }) => handLists(file, text, known)),
    patterns: [...code, ...ruleset.map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }))].flatMap(({ file, text }) => patternsIn(file, text)),
    leftovers: measureLeftovers(root, createSources(root)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.cwd();
  const file = process.env.RESULTS ?? join(root, 'tests/fixtures/create/duplicates-round-1.json');
  const report = process.env.JSCPD ?? join(root, 'snapshots/evaluate/jscpd/jscpd-report.json');
  const kept = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) as Record<string, unknown>;
  const measured = measure(root, JSON.parse(readFileSync(report, 'utf8')) as JscpdReport);
  const read = (path: string): unknown => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined);
  const probes = read(process.env.PROBES ?? join(root, 'snapshots/evaluate/twins.json'));
  const words = read(process.env.WORDS ?? join(root, 'snapshots/evaluate/words.json'));
  const coverage = unjudged(measured);
  writeFileSync(file, `${JSON.stringify({ ...kept, coverage, verdicts: VERDICTS.map(({ covers: _covers, ...verdict }) => verdict), measured, ...(probes !== undefined && { probes }), ...(words !== undefined && { words }) }, null, 2)}\n`);
  console.log(JSON.stringify(coverage, null, 1));
  console.log(`${measured.exact.copies} exact copies, ${measured.near.length} groups of near copies, ${measured.lists.length} hand-written lists, ${measured.leftovers.exports.length} exports to check`);
}
