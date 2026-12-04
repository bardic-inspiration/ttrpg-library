// Similar entries for a detail page's margin (docs/site.md#detail-page,
// docs/site.md#type-registry): each type may declare `similar` (`match`, `prefer`, `near`) in the
// registry; a type without it lists entries from the same source, by name. Both cap at six.

import type { SimilarConfig } from '../../../scripts/build-index/index.ts';
import { isSpan } from './gallery/values.ts';

export const SIMILAR_LIMIT = 6;

export interface SimilarCandidate {
  key: string;
  ruleset: string;
  type: string;
  name: string;
  sourceKey: string;
  facets: Record<string, unknown>;
}

function facetEqual(a: unknown, b: unknown): boolean {
  if (a === undefined || a === null || b === undefined || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const sa = [...a].map(String).sort();
    const sb = [...b].map(String).sort();
    return sa.every((v, i) => v === sb[i]);
  }
  return a === b;
}

function numeric(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (isSpan(value)) return (value.min + value.max) / 2;
  return undefined;
}

/**
 * Computes up to `limit` entries similar to `self`:
 * - When `config` is declared: other entries of the same ruleset and type whose `match` facets
 *   equal `self`'s, ordered by how many `prefer` facets also match (descending), then distance on
 *   `near` (ascending), then name.
 * - Without `config`: other entries of the same ruleset, type, and source, ordered by name.
 */
export function similarEntries<T extends SimilarCandidate>(
  self: T,
  candidates: readonly T[],
  config: SimilarConfig | undefined,
  limit: number = SIMILAR_LIMIT,
): T[] {
  const pool = candidates.filter((c) => c.ruleset === self.ruleset && c.type === self.type && c.key !== self.key);
  if (!config) {
    return pool
      .filter((c) => c.sourceKey === self.sourceKey)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit);
  }
  const match = config.match ?? [];
  const prefer = config.prefer ?? [];
  const near = config.near;
  const selfNear = near === undefined ? undefined : numeric(self.facets[near]);
  const preferCount = (c: T) => prefer.reduce((n, path) => n + (facetEqual(c.facets[path], self.facets[path]) ? 1 : 0), 0);
  const distance = (c: T) => {
    if (near === undefined) return 0;
    const val = numeric(c.facets[near]);
    return selfNear !== undefined && val !== undefined ? Math.abs(val - selfNear) : Number.POSITIVE_INFINITY;
  };
  return pool
    .filter((c) => match.every((path) => facetEqual(c.facets[path], self.facets[path])))
    .sort((a, b) => preferCount(b) - preferCount(a) || distance(a) - distance(b) || a.name.localeCompare(b.name))
    .slice(0, limit);
}
