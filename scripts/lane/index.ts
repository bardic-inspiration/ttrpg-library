export type Lane = 'content' | 'dev';

/** Branch prefixes per lane (docs/workflow.md#work-lanes). */
export const LANE_PREFIXES: Record<Lane, readonly string[]> = {
  content: ['gen/', 'revise/', 'manual/'],
  dev: ['dev/', 'dependabot/'],
};

/** Paths only the content lane may change, or a dev PR with the `migration` label. */
const CONTENT_PATHS = ['content/', 'assets/images/'];

/**
 * Paths outside content that a content PR may also change: an import's credit line in
 * ATTRIBUTION.md (docs/generation.md#imports). A dev PR changes them freely.
 */
const CONTENT_LANE_EXTRAS = ['ATTRIBUTION.md'];

/**
 * Paths no code or test reads, so a PR that changes only these skips the
 * content and dev checks (docs/workflow.md#docs-only-prs): Markdown at the repo
 * root, `docs/**`, and the issue and dev PR templates. A file that a test or
 * script reads (`docs/routines.md`, `ATTRIBUTION.md`, which `npm run import`
 * rewrites, the content PR template) stays code.
 */
const DOCS_EXCEPTIONS = ['docs/routines.md', 'ATTRIBUTION.md'];

export function isDocsPath(path: string): boolean {
  if (DOCS_EXCEPTIONS.includes(path)) return false;
  if (!path.includes('/')) return path.endsWith('.md');
  if (path.startsWith('docs/')) return true;
  if (/^\.github\/ISSUE_TEMPLATE\/[^/]+\.md$/.test(path)) return true;
  return path === '.github/PULL_REQUEST_TEMPLATE/dev.md';
}

/**
 * Markdown that tests read but no build, type, or style check does, so a PR
 * that changes only these and docs skips `content-checks` and runs only the
 * tests and the link check (docs/workflow.md#text-only-prs): the track specs,
 * the skills, the guidelines, `docs/routines.md`, `ATTRIBUTION.md`, and the
 * content PR template.
 */
const TEST_TEXT_FILES = ['docs/routines.md', 'ATTRIBUTION.md', '.github/PULL_REQUEST_TEMPLATE/content.md'];

export function isTestTextPath(path: string): boolean {
  if (!path.endsWith('.md')) return false;
  if (TEST_TEXT_FILES.includes(path)) return true;
  if (path.startsWith('spec/') || path.startsWith('.claude/skills/')) return true;
  return /^rulesets\/[^/]+\/guidelines\/[^/]+\.md$/.test(path);
}

/**
 * The original-ruleset fixtures and their own tests (docs/rulesets.md#fixture-rulesets). Their tests run
 * in the `originals` job, only on a PR that changes these paths or closes a milestone.
 */
const ORIGINALS_PATHS = ['tests/fixtures/originals/', 'tests/originals/'];

export const isOriginalsPath = (path: string): boolean => ORIGINALS_PATHS.some((prefix) => path.startsWith(prefix));

/**
 * Paths that affect the built Astro site: templates, shared lib, config, schemas, index builder,
 * package manifest, and non-guideline ruleset files.
 */
const SITE_BUILD_PREFIXES = ['site/', 'lib/', 'config/', 'schemas/', 'scripts/build-index/'];
const SITE_BUILD_FILES = ['package.json', 'package-lock.json'];

export function isSiteBuildPath(path: string): boolean {
  if (SITE_BUILD_FILES.includes(path)) return true;
  if (SITE_BUILD_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;
  return path.startsWith('rulesets/') && !isTestTextPath(path);
}

/** Paths that affect `npm run validate` or the site build. */
export const isValidatePath = (path: string): boolean =>
  isContentPath(path) || path.startsWith('scripts/validate/') || isSiteBuildPath(path);

/** The label on the PR that closes a milestone, which runs every check (docs/workflow.md#milestone-prs). */
export const MILESTONE_LABEL = 'milestone';

export interface LaneInput {
  branch: string;
  /** Paths the PR changes, relative to the repo root. */
  paths: string[];
  labels: string[];
}

export interface LaneResult {
  lane: Lane | undefined;
  contentChanged: boolean;
  /** Every changed path is docs (and there is at least one). False on a milestone PR. */
  docsOnly: boolean;
  /** Not docs-only, and every changed path is docs or Markdown only tests read. False on a milestone PR. */
  textOnly: boolean;
  /** The PR has the milestone label, so it gets every check, accessibility included. */
  milestone: boolean;
  /** The PR changes the original-ruleset fixtures or their tests, or closes a milestone, so their own tests run. */
  originalsChanged: boolean;
  /** Whether `content-checks` needs to run `npm run validate` (and `build:index` / `pr-summary`). */
  validateNeeded: boolean;
  /** Whether `content-checks` needs to run `astro build` (full on milestone, sampled otherwise). */
  siteBuildNeeded: boolean;
  errors: string[];
}

/** Prefixes that never get a lane, so a branch under them can't merge. */
export const REJECTED_PREFIXES: readonly string[] = ['spike/'];

/**
 * A branch with a lane prefix is in that lane. Any other branch (a GitHub
 * web-editor `<user>-patch-1`, a `claude/...` cloud-session name) is in the dev
 * lane, whose rules still block content changes without the `migration` label.
 * Only a rejected prefix has no lane.
 */
export function laneOf(branch: string): Lane | undefined {
  for (const lane of Object.keys(LANE_PREFIXES) as Lane[]) {
    if (LANE_PREFIXES[lane].some((prefix) => branch.startsWith(prefix))) return lane;
  }
  if (REJECTED_PREFIXES.some((prefix) => branch.startsWith(prefix))) return undefined;
  return 'dev';
}

export function isContentPath(path: string): boolean {
  return CONTENT_PATHS.some((prefix) => path.startsWith(prefix));
}

/** Applies the lane rules (docs/workflow.md#lane-rules) to a PR. */
export function checkLane({ branch, paths, labels }: LaneInput): LaneResult {
  const lane = laneOf(branch);
  const contentChanged = paths.some(isContentPath);
  const milestone = labels.includes(MILESTONE_LABEL);
  const docsOnly = !milestone && paths.length > 0 && paths.every(isDocsPath);
  const textOnly =
    !milestone && !docsOnly && paths.length > 0 && paths.every((path) => isDocsPath(path) || isTestTextPath(path));
  const originalsChanged = milestone || paths.some(isOriginalsPath);
  const validateNeeded = milestone || paths.some(isValidatePath);
  const siteBuildNeeded = milestone || paths.some(isSiteBuildPath);
  const errors: string[] = [];
  const list = (items: string[]) => items.map((item) => `  ${item}`).join('\n');

  if (lane === undefined) {
    errors.push(
      `Branch "${branch}" is under a prefix that can't merge (${REJECTED_PREFIXES.join(', ')}). Open the PR from a new branch.`,
    );
  } else if (lane === 'content') {
    const outside = paths.filter((path) => !isContentPath(path) && !CONTENT_LANE_EXTRAS.includes(path));
    if (outside.length > 0) {
      errors.push(
        `A content-lane PR may change only content/**, assets/images/**, and ${CONTENT_LANE_EXTRAS.join(', ')}. Outside those:\n${list(outside)}`,
      );
    }
  } else if (needsMigrationLabel({ branch, paths, labels })) {
    errors.push(
      `A dev-lane PR may change content only with the migration label, which the labeler adds. Content paths:\n${list(paths.filter(isContentPath))}`,
    );
  }
  return { lane, contentChanged, docsOnly, textOnly, milestone, originalsChanged, validateNeeded, siteBuildNeeded, errors };
}

/** Whether a PR is a dev PR that changes content without the `migration` label the labeler adds. */
export const needsMigrationLabel = ({ branch, paths, labels }: LaneInput): boolean =>
  laneOf(branch) === 'dev' && paths.some(isContentPath) && !labels.includes('migration');

export interface WaitOptions {
  /** How many times to read the labels (default 12). */
  attempts?: number;
  /** The pause before each read (default 5 seconds). */
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Reads a PR's current labels until `label` appears, for up to `attempts`
 * reads, and returns the last labels read (docs/workflow.md#labeling). The labeler adds
 * `migration` a few seconds after a PR opens or changes, with the workflow's
 * token, and GitHub starts no new run for that label event, so the lane job
 * waits for it instead of reading only the labels in its event payload.
 */
export async function waitForLabel(
  label: string,
  fetchLabels: () => Promise<string[]>,
  { attempts = 12, delayMs = 5000, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }: WaitOptions = {},
): Promise<string[]> {
  let labels: string[] = [];
  for (let i = 0; i < attempts; i++) {
    await sleep(delayMs);
    labels = await fetchLabels();
    if (labels.includes(label)) break;
  }
  return labels;
}
