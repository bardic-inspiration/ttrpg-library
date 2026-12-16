// Review math and policy live in one place (docs/site/reviews.md): the weighted rating, means, and
// ranking are computed only in site/src/lib/reviews/, and the policy text only on the guidelines page.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '../../site/src');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx|astro)$/.test(name) ? [path] : [];
  });
const outside = files(SRC).filter((f) => !relative(SRC, f).startsWith(join('lib', 'reviews')));

describe('review logic stays in site/src/lib/reviews/', () => {
  it('computes no weighted score, prior, or mean of ratings elsewhere', () => {
    const offenders = outside.filter((f) => {
      const code = readFileSync(f, 'utf8');
      return /RATING_PRIOR_WEIGHT|weightedScore\s*\(|globalMean\s*\(/.test(code) || /\.reduce\([^)]*\.rating\b/.test(code);
    });
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });
});
