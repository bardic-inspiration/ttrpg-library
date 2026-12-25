// Lens D's leftovers (issue #925): what the create folders declare and nothing uses. An export's uses are the imports of it in
// the site, the ruleset, the shared code, the scripts, and the tests; a prop's are the attributes and spreads of the site's JSX.
// TypeScript names the unused locals. Class names, custom properties, and phrases are found by name in every source file, a name built in a template included.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import postcss from 'postcss';
import ts from 'typescript';

export interface Leftover {
  name: string;
  at: string;
  /** `nowhere`, `its own file`, or the kinds of file that use it, when none is the site or the ruleset. */
  used: string;
}

const walk = (dir: string, keep: RegExp): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (/^(?:node_modules|dist.*|public.*|\.astro)$/.test(e.name) ? [] : walk(join(dir, e.name), keep)) : keep.test(e.name) ? [join(dir, e.name)] : [],
  );

const ROOTS = ['site/src', 'rulesets', 'lib', 'scripts', 'tests'];

const kindOf = (file: string): string => (/^tests\//.test(file) ? 'tests' : /^scripts\//.test(file) ? 'scripts' : /^site\/src\/styleguide\//.test(file) ? 'the style guide' : 'the site');

const exported = (node: ts.Node) => ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const isDefault = (node: ts.Node) => ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

/** What `package.json`'s `imports` name each folder. */
const FOLDERS: readonly [string, string][] = [['#site/', 'site/src/'], ['#rulesets/', 'rulesets/'], ['#lib/', 'lib/'], ['#scripts/', 'scripts/'], ['#tests/', 'tests/'], ['@library/', '']];
const resolved = (from: string, specifier: string): string => {
  if (specifier.startsWith('.')) return join(dirname(from), specifier);
  const [alias, folder] = FOLDERS.find(([alias]) => specifier.startsWith(alias)) ?? ['', ''];
  return folder + specifier.slice(alias.length);
};

/** Each name a file imports or passes on, as `<file>#<name>`; `*` for a whole module, a dynamic import among them. */
export function importsOf(file: string, text: string): string[] {
  // An Astro page's imports are its frontmatter's and its scripts'.
  const source = ts.createSourceFile(file, file.endsWith('.astro') ? (text.match(/(?<=^---\n)[^]*?(?=\n---)|(?<=<script[^>]*>)[^]*?(?=<\/script>)/g) ?? []).join('\n') : text, ts.ScriptTarget.Latest, false, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const module = resolved(file, node.moduleSpecifier.text);
      const named = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause;
      if (named && (ts.isNamedImports(named) || ts.isNamedExports(named))) for (const each of named.elements) out.push(`${module}#${(each.propertyName ?? each.name).text}`);
      else if (named || ts.isExportDeclaration(node)) out.push(`${module}#*`);
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) out.push(`${resolved(file, node.arguments[0].text)}#*`);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

/** The exports of the create folders that no other file of the site or the ruleset imports. A glob import takes a form's default alone. */
function unusedExports(root: string, files: readonly string[]): Leftover[] {
  const users = new Map<string, Set<string>>();
  for (const path of ROOTS.flatMap((dir) => walk(join(root, dir), /\.(?:tsx?|astro)$/))) {
    const file = relative(root, path);
    for (const key of importsOf(file, readFileSync(path, 'utf8'))) users.set(key, (users.get(key) ?? new Set()).add(file));
  }
  return files.flatMap((file) => {
    const text = readFileSync(join(root, file), 'utf8');
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const mentions = new Map<string, number>();
    const count = (node: ts.Node): void => {
      if (ts.isIdentifier(node)) mentions.set(node.text, (mentions.get(node.text) ?? 0) + 1);
      ts.forEachChild(node, count);
    };
    count(source);
    const names = source.statements.flatMap((statement): ts.Identifier[] => {
      if (!exported(statement) || isDefault(statement)) return [];
      if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.flatMap((d) => (ts.isIdentifier(d.name) ? [d.name] : []));
      const { name } = statement as ts.DeclarationStatement;
      return name && ts.isIdentifier(name) ? [name] : [];
    });
    return names.flatMap((name): Leftover[] => {
      const outside = new Set([...(users.get(`${file}#${name.text}`) ?? []), ...(users.get(`${file}#*`) ?? [])].map(kindOf));
      if (outside.has('the site')) return [];
      const where = [...(mentions.get(name.text)! > 1 ? ['its own file'] : []), ...outside];
      return [{ name: name.text, at: `${file}:${source.getLineAndCharacterOfPosition(name.getStart(source)).line + 1}`, used: where.join(', ') || 'nowhere' }];
    });
  });
}

const isComponent = (name: string) => /^[A-Z]/.test(name);

/** The props each component of a file declares, by the component's name: its parameter's type, written there or in the file's own `…Props`. */
export function propsIn(file: string, text: string): { component: string; name: string; line: number }[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const types = new Map<string, ts.Node>();
  for (const statement of source.statements) if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) types.set(statement.name.text, statement);
  const membersOf = (type: ts.Node | undefined): ts.PropertySignature[] => {
    if (!type) return [];
    if (ts.isTypeReferenceNode(type)) return membersOf(types.get(type.typeName.getText(source)));
    if (ts.isInterfaceDeclaration(type) || ts.isTypeLiteralNode(type)) return type.members.filter((m): m is ts.PropertySignature => ts.isPropertySignature(m));
    if (ts.isTypeAliasDeclaration(type)) return membersOf(type.type);
    if (ts.isIntersectionTypeNode(type) || ts.isUnionTypeNode(type)) return type.types.flatMap(membersOf);
    return [];
  };
  return source.statements.flatMap((statement) => {
    const functions: [string, ts.SignatureDeclaration][] = ts.isFunctionDeclaration(statement) && statement.name
      ? [[statement.name.text, statement]]
      : ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.flatMap((d): [string, ts.SignatureDeclaration][] => (ts.isIdentifier(d.name) && d.initializer && ts.isArrowFunction(d.initializer) ? [[d.name.text, d.initializer]] : []))
        : [];
    return functions.filter(([name]) => isComponent(name)).flatMap(([component, signature]) => {
      const names = new Map(membersOf(signature.parameters[0]?.type).map((m) => [m.name.getText(source), m]));
      return [...names].map(([name, member]) => ({ component, name, line: source.getLineAndCharacterOfPosition(member.getStart(source)).line + 1 }));
    });
  });
}

/** What a file's JSX gives each component: its attributes, and the keys of the objects it spreads; `*` for a spread that names no key. */
export function givenIn(file: string, text: string): [component: string, prop: string][] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: [string, string][] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const component = node.tagName.getText(source);
      if (isComponent(component)) {
        if (ts.isJsxOpeningElement(node)) out.push([component, 'children']);
        for (const each of node.attributes.properties) {
          if (ts.isJsxAttribute(each)) out.push([component, each.name.getText(source)]);
          else {
            const keys: string[] = [];
            const keysOf = (at: ts.Node): void => {
              if (ts.isObjectLiteralExpression(at)) keys.push(...at.properties.map((p) => p.name?.getText(source) ?? '*'));
              else ts.forEachChild(at, keysOf);
            };
            keysOf(each.expression);
            out.push(...(keys.length > 0 ? keys : ['*']).map((key): [string, string] => [component, key]));
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

/** The props of the create folders' components that no JSX of the site gives. */
function unusedProps(root: string, files: readonly string[]): Leftover[] {
  const [given, shown] = [new Map<string, Set<string>>(), new Map<string, Set<string>>()];
  const collect = (dir: string) => {
    for (const path of walk(join(root, dir), /\.(?:tsx|astro)$/)) {
      const into = kindOf(relative(root, path)) === 'the site' ? given : shown;
      const text = readFileSync(path, 'utf8');
      // An Astro page's markup reads as JSX past its frontmatter.
      for (const [component, prop] of givenIn(path, path.endsWith('.astro') ? `<>${text.replace(/^---\n[^]*?\n---/, '')}</>` : text)) into.set(component, (into.get(component) ?? new Set()).add(prop));
    }
  };
  collect('site/src');
  const tests = walk(join(root, 'tests/site'), /\.ts$/).map((path) => readFileSync(path, 'utf8'));
  return files.filter((file) => file.endsWith('.tsx')).flatMap((file) =>
    propsIn(file, readFileSync(join(root, file), 'utf8')).flatMap(({ component, name, line }): Leftover[] => {
      const props = given.get(component);
      if (props?.has(name)) return [];
      const how = shown.get(component)?.has(name) ? 'the style guide' : !props ? 'the component is in no JSX of the site' : props.has('*') ? 'given by no name, but the component takes a spread' : 'nowhere';
      // A test gives a prop as a key of an object, so one of that name in a test that names the component may be it.
      const tested = tests.some((test) => new RegExp(`\\b${component}\\b[^;]*\\b${name}: `).test(test));
      return [{ name: `${component}.${name}`, at: `${file}:${line}`, used: tested && how === 'nowhere' ? 'tests, perhaps' : how }];
    }),
  );
}

/** The locals, parameters, and imports TypeScript calls unused. */
function unusedLocals(root: string, files: readonly string[]): Leftover[] {
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2024, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, resolveJsonModule: true,
    noEmit: true, strict: true, skipLibCheck: true, noUnusedLocals: true, noUnusedParameters: true, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'preact', types: ['node', 'vite/client'], paths: { '@library/*': [join(root, '*')] },
  };
  const program = ts.createProgram(files.map((file) => join(root, file)), options);
  return files.flatMap((file) =>
    program.getSemanticDiagnostics(program.getSourceFile(join(root, file))!)
      .filter((d) => d.reportsUnnecessary || [6133, 6192, 6196, 6198].includes(d.code))
      .map((d) => ({ name: ts.flattenDiagnosticMessageText(d.messageText, ' '), at: `${file}:${d.file!.getLineAndCharacterOfPosition(d.start!).line + 1}`, used: 'nowhere' })),
  );
}

/** Whether a source writes `name`, whole or as a prefix before `${`: a class built as `page-row--${kind}` uses every `page-row--…`. */
export function writes(text: string, name: string): boolean {
  if (new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text)) return true;
  return [...text.matchAll(/(?<![\w-])([\w-]*(?:--|__|-))\$\{/g)].some(([, prefix]) => /(?:--|__)$/.test(prefix!) && name.startsWith(prefix!));
}

/** The class names a stylesheet's rules select, with their first line. */
export function classesIn(css: string): Map<string, number> {
  const out = new Map<string, number>();
  postcss.parse(css).walkRules((rule) => {
    for (const [, name] of rule.selector.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) if (!out.has(name!)) out.set(name!, rule.source?.start?.line ?? 0);
  });
  return out;
}

export function measureLeftovers(root: string, files: readonly string[]) {
  const code = files.filter((file) => /\.tsx?$/.test(file));
  const read = (file: string) => readFileSync(file, 'utf8');
  const markup = walk(join(root, 'site/src'), /\.(?:tsx?|astro)$/).map((file) => ({ file: relative(root, file), text: read(file) }));
  const styles = walk(join(root, 'site/src'), /\.(?:css|astro)$/).map((file) => ({ file: relative(root, file), text: read(file) }));
  const sheets = files.filter((file) => file.endsWith('.css'));

  const defined = new Map(styles.filter((s) => s.file.endsWith('.css')).flatMap(({ file, text }) => [...classesIn(text)].map(([name, line]) => [name, `${file}:${line}`] as const)));
  const classes = sheets.flatMap((file) =>
    [...classesIn(read(join(root, file)))].filter(([name]) => !markup.some(({ text }) => writes(text, name))).map(([name, line]) => ({ name: `.${name}`, at: `${file}:${line}`, used: 'nowhere' })),
  );
  // A class the create code writes that no stylesheet selects.
  const unstyled = code.flatMap((file) => {
    const text = read(join(root, file));
    const astro = styles.filter((s) => s.file.endsWith('.astro'));
    return [...new Set([...text.matchAll(/class(?:Name)?=(?:"([^"]+)"|\{(?:\[)?'([^']+)')/g)].flatMap((m) => (m[1] ?? m[2] ?? '').split(/\s+/)))]
      .filter((name) => name && !defined.has(name) && !astro.some((s) => new RegExp(`\\.${name}(?![\\w-])`).test(s.text)))
      .map((name) => ({ name: `.${name}`, at: file, used: 'by no stylesheet' }));
  });

  // Custom properties: those the create stylesheets set, and those the token files name for the create page.
  const tokens = styles.flatMap(({ file, text }) =>
    [...text.matchAll(/^\s*(--[\w-]+)\s*:/gm)]
      .map((m) => ({ name: m[1]!, file, line: text.slice(0, m.index).split('\n').length + (m[0].startsWith('\n') ? 1 : 0) }))
      .filter(({ name }) => sheets.includes(file) || /^--(?:create|page|creature-sheet|class-sheet|editor|slot|suggest|neighbours|parts-bin|rescale)/.test(name)),
  );
  const everything = [...styles, ...markup].map((s) => s.text).join('\n');
  const properties = tokens
    .filter(({ name }) => !new RegExp(`var\\(\\s*${name}(?![\\w-])|['"\`]${name}['"\`]`).test(everything))
    .map(({ name, file, line }) => ({ name, at: `${file}:${line}`, used: 'nowhere' }));

  // The phrase book's sentences no code names, whole or as a template's prefix.
  const book = JSON.parse(read(join(root, 'rulesets/dnd-5e-2024/phrases.json'))) as { sentences?: Record<string, unknown> };
  const callers = [...markup, ...['rulesets', 'lib', 'scripts'].flatMap((dir) => walk(join(root, dir), /\.tsx?$/)).map((file) => ({ file, text: read(file) }))].map((s) => s.text).join('\n');
  const prefixes = [...callers.matchAll(/`([\w.]+\.)\$\{/g)].map((m) => m[1]!);
  // A key line's and a card line's keys are built by `keyLineKey`, from a prefix it is given.
  if (callers.includes('keyLineKey(')) prefixes.push('keyLine.', 'cardLine.');
  const phrases = Object.keys(book.sentences ?? {})
    .filter((key) => !new RegExp(`['"\`]${key.replace(/\./g, '\\.')}['"\`]`).test(callers) && !prefixes.some((prefix) => key.startsWith(prefix)))
    .map((key) => ({ name: key, at: 'rulesets/dnd-5e-2024/phrases.json', used: 'nowhere' }));

  return { exports: unusedExports(root, code), props: unusedProps(root, code), locals: unusedLocals(root, code), classes, unstyled, properties, checkedProperties: new Set(tokens.map((t) => t.name)).size, phrases, checkedPhrases: Object.keys(book.sentences ?? {}).length };
}
