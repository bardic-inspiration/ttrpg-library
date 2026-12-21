// The page forms build from the page primitives (docs/site/create.md#page-forms): no form module under
// site/src/rulesets/*/forms/ imports the classic form's field controls (`fields.tsx`) or `RepeatList`, apart from the
// creature form, which keeps the classic layout.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RULESETS = join(process.cwd(), 'site/src/rulesets');
const CLASSIC = new Set(['creature-form.tsx', 'creature.ts']);
const IMPORT = /^\s*import\b[^;]*?from\s+['"]([^'"]+)['"]/gm;

const formFiles = readdirSync(RULESETS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => {
    const dir = join(RULESETS, d.name, 'forms');
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return [];
    }
    return names.filter((name) => /\.tsx?$/.test(name)).map((name) => ({ ruleset: d.name, name, path: join(dir, name) }));
  });

const imports = (text: string) => [...text.matchAll(IMPORT)].map((m) => m[1]!);
const classic = (from: string) => /(?:^|\/)fields(?:\.tsx)?$/.test(from) || /(?:^|\/)RepeatList(?:\.tsx)?$/.test(from);

describe('page form imports', () => {
  it('finds the form modules', () => {
    expect(formFiles.some((f) => f.name === 'creature-form.tsx')).toBe(true);
    expect(formFiles.filter((f) => f.name.endsWith('-sheet.tsx')).length).toBeGreaterThanOrEqual(9);
  });

  it('reads an import that spans lines', () => {
    expect(imports("import {\n  TextField,\n} from '#site/components/create/fields.tsx';").filter(classic)).toHaveLength(1);
    expect(imports("import RepeatList from '../../components/shared/RepeatList.tsx';").filter(classic)).toHaveLength(1);
    expect(imports("import ListPick from './ListPick.tsx';").filter(classic)).toHaveLength(0);
  });

  it.each(formFiles.filter((f) => !CLASSIC.has(f.name)).map((f) => [`${f.ruleset}/${f.name}`, f.path] as const))(
    '%s imports neither fields.tsx nor RepeatList',
    (_name, path) => {
      expect(imports(readFileSync(path, 'utf8')).filter(classic)).toEqual([]);
    },
  );
});
