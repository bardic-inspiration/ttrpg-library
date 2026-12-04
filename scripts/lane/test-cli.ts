import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { selectTests } from './select-tests.ts';

// Runs `vitest run` for the PR in `dev-checks` (docs/workflow.md#ci-checks): the full
// suite on milestone PRs or shared-infra changes, otherwise `--changed <BASE_SHA>` plus
// any test suites whose non-imported inputs (schemas, config, content, guidelines, etc.) changed.
const baseSha = process.env.BASE_SHA;
const headSha = process.env.HEAD_SHA;
const milestone = process.env.MILESTONE === 'true';

if (!baseSha || !headSha) {
  throw new Error('BASE_SHA and HEAD_SHA must be set');
}

const diff = execFileSync('git', ['diff', '--name-only', `${baseSha}...${headSha}`], { encoding: 'utf8' });
const paths = diff.split('\n').filter(Boolean);
const { runAll, extraTests } = selectTests(paths, milestone);
const vitestBin = join(import.meta.dirname, '../../node_modules/vitest/vitest.mjs');

function runVitest(args: string[]): void {
  const result = spawnSync(process.execPath, [vitestBin, 'run', ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (runAll) {
  console.log('Running full test suite.');
  runVitest([]);
} else {
  console.log(`Running tests changed since ${baseSha.slice(0, 7)} (--passWithNoTests).`);
  runVitest(['--changed', baseSha, '--passWithNoTests']);
  if (extraTests.length > 0) {
    console.log(`Running extra tests for non-imported inputs: ${extraTests.join(', ')}`);
    runVitest(extraTests);
  }
}
