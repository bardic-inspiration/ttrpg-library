// Maps changed repo paths to extra test files whose non-imported inputs changed
// (docs/workflow.md#ci-checks), so `vitest run --changed` doesn't miss them.

const FULL_SUITE_PREFIXES = ['scripts/validate/', 'lib/'];
const FULL_SUITE_FILES = ['package.json', 'package-lock.json', 'vitest.config.ts', 'tests/helpers.ts'];

const EXTRA_TEST_RULES: { match: (path: string) => boolean; tests: string[] }[] = [
  {
    match: (p) => p.startsWith('schemas/'),
    tests: ['tests/validate.test.ts', 'tests/rulesets/dnd-5e-2024/schemas.test.ts', 'tests/build-index.test.ts'],
  },
  {
    match: (p) => p.startsWith('config/'),
    tests: ['tests/build-index.test.ts', 'tests/validate.test.ts', 'tests/licenses.test.ts', 'tests/settings.test.ts', 'tests/site'],
  },
  {
    match: (p) => p.startsWith('content/') || p.startsWith('assets/images/'),
    tests: ['tests/rulesets/dnd-5e-2024', 'tests/srd-coverage.test.ts'],
  },
  {
    match: (p) => /^rulesets\/[^/]+\/guidelines\/[^/]+\.md$/.test(p),
    tests: ['tests/rulesets/guidelines.test.ts', 'tests/generate-skill.test.ts'],
  },
  {
    match: (p) => /^rulesets\/[^/]+\/rules\//.test(p),
    tests: ['tests/rules', 'tests/rulesets'],
  },
  {
    match: (p) => p.startsWith('.claude/skills/'),
    tests: ['tests/generate-skill.test.ts', 'tests/revise-skill.test.ts', 'tests/srd-coverage.test.ts'],
  },
  {
    match: (p) => p === 'docs/routines.md',
    tests: ['tests/routines-doc.test.ts'],
  },
  {
    match: (p) => p === 'ATTRIBUTION.md',
    tests: ['tests/import.test.ts'],
  },
  {
    match: (p) => p.startsWith('.github/'),
    tests: ['tests/issue-forms.test.ts', 'tests/deploy.test.ts', 'tests/lane.test.ts'],
  },
  {
    match: (p) => p.startsWith('spec/'),
    tests: ['tests/stage-spec.test.ts', 'tests/zone-refs.test.ts'],
  },
];

export interface TestSelection {
  runAll: boolean;
  extraTests: string[];
}

export function selectTests(paths: string[], milestone: boolean): TestSelection {
  if (
    milestone ||
    paths.length === 0 ||
    paths.some((p) => FULL_SUITE_FILES.includes(p) || FULL_SUITE_PREFIXES.some((prefix) => p.startsWith(prefix)))
  ) {
    return { runAll: true, extraTests: [] };
  }
  const extra = new Set<string>();
  for (const path of paths) {
    for (const rule of EXTRA_TEST_RULES) {
      if (rule.match(path)) {
        for (const test of rule.tests) extra.add(test);
      }
    }
  }
  return { runAll: false, extraTests: [...extra] };
}
