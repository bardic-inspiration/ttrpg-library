import { getViteConfig } from 'astro/config';
import { LIBRARY_ALIAS, REPO_ROOT } from '../../lib/library-root.ts';

// Runs the measurement script as a test file (the `.eval.ts` name keeps `npm test` from running it).
export default getViteConfig(
  { resolve: { alias: { [LIBRARY_ALIAS]: REPO_ROOT } }, test: { include: ['tests/evaluate-create/*.eval.ts'], root: REPO_ROOT } },
  { logLevel: 'error' },
);
