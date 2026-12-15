import { getViteConfig } from 'astro/config';
import { LIBRARY_ALIAS, REPO_ROOT } from '../../lib/library-root.ts';

// Runs the measurement script as a test file (it isn't under tests/, so `npm test` skips it).
export default getViteConfig(
  { resolve: { alias: { [LIBRARY_ALIAS]: REPO_ROOT } }, test: { include: ['scripts/evaluate-create/*.eval.ts'], root: REPO_ROOT } },
  { logLevel: 'error' },
);
