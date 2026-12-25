// The census's list of places (issue #925, lens C): every control the create forms mount, read from their source with the TypeScript
// parser, so no place is missed and a later round finds the same list. `census.ts` gives each place its kind of value.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

/** The components, and plain elements, that show or change a value. */
export const CONTROLS: ReadonlySet<string> = new Set([
  // Page primitives.
  'Scrub', 'DiceField', 'DiePick', 'RangeField', 'EditText', 'EditList', 'ListPick', 'SuggestText', 'ToggleChip', 'CycleChip', 'AbilityChips', 'AbilityJoin',
  'ChipSet', 'RefPick', 'PickList', 'RefSearch', 'EntryList', 'Optional', 'OptionalText', 'DashNumber', 'MoveButtons', 'GhostAdd', 'LevelTrack', 'CostField', 'OptionCostField', 'RemoveButton', 'Row',
  // Controls one form or card declares.
  'Adjusted', 'Feet', 'RemovableText', 'ArmorPick', 'RechargeField', 'UsesField', 'DamageFields', 'SpellRows', 'HeightField', 'EquipmentRefs', 'RefList', 'LevelRows', 'ModifierValue', 'OwnName', 'PrintedAs',
  // The site's own fields and the plain elements.
  'NumberField', 'TextField', 'RepeatList', 'Chip', 'input', 'select', 'textarea',
]);

export interface Place {
  /** Under `site/src/`. */
  file: string;
  line: number;
  control: string;
  /** The accessible label, or the text a button shows, as written in the source. */
  label: string;
  path: string;
  /** The other props that decide what it is, such as `prose` or `step`. */
  props: string[];
  /** The component of the file that mounts it. */
  within: string;
}

const KEPT = ['prose', 'wrap', 'step', 'steps', 'format', 'flat', 'bonus', 'one', 'max', 'text', 'count', 'fixed', 'placeholder', 'rows', 'type', 'remove', 'as'];

/** An attribute's source text, a string literal without its quotes. */
function attribute(node: ts.JsxAttribute, source: ts.SourceFile): string {
  const value = node.initializer;
  if (!value) return 'true';
  if (ts.isStringLiteral(value)) return value.text;
  const inner = ts.isJsxExpression(value) ? value.expression : value;
  return (inner?.getText(source) ?? '').replace(/\s+/g, ' ').slice(0, 90);
}

/** The nearest named function around a node. */
function owner(node: ts.Node): string {
  for (let at: ts.Node | undefined = node.parent; at; at = at.parent) {
    if (ts.isFunctionDeclaration(at) && at.name) return at.name.text;
    if (ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && /^[A-Z]/.test(at.name.text)) return at.name.text;
  }
  return '';
}

/** Every control one source file mounts. */
export function controlsIn(file: string, text: string): Place[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const places: Place[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const control = node.tagName.getText(source);
      if (CONTROLS.has(control)) {
        const given = new Map(node.attributes.properties.filter(ts.isJsxAttribute).map((a) => [a.name.getText(source), attribute(a, source)]));
        places.push({
          file,
          line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
          control,
          label: given.get('label') ?? given.get('aria-label') ?? given.get('name') ?? '',
          path: given.get('path') ?? given.get('data-control-path') ?? '',
          props: KEPT.filter((name) => given.has(name)).map((name) => `${name}=${given.get(name)}`),
          within: owner(node),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return places;
}

const FORMS = 'rulesets/dnd-5e-2024/forms';
const CREATE = 'components/create';

/** The files of the create forms that mount controls: the ten sheets and their parts, the page primitives, the margin, and the tools. */
export function createFiles(root: string): string[] {
  const src = join(root, 'site/src');
  const tsx = (dir: string) => (existsSync(join(src, dir)) ? readdirSync(join(src, dir)).filter((name) => name.endsWith('.tsx')).map((name) => `${dir}/${name}`) : []);
  return [...tsx(FORMS), ...tsx(CREATE), ...tsx(`${CREATE}/page`), 'components/shared/RulesTextEditor.tsx'].sort();
}

export const createPlaces = (root: string): Place[] => createFiles(root).flatMap((file) => controlsIn(file, readFileSync(join(root, 'site/src', file), 'utf8')));
