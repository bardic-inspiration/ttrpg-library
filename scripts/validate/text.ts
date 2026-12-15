// Reading the blocklist (docs/licensing.md#blocklist); the checks that use it are in lib/check/text.ts.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BLOCKLIST_FILE } from '#lib/check/text.ts';

/** Reads the blocklist: a JSON array of non-empty strings. */
export async function loadBlocklist(root: string): Promise<string[]> {
  const terms: unknown = JSON.parse(await readFile(join(root, BLOCKLIST_FILE), 'utf8'));
  if (!Array.isArray(terms) || !terms.every((t) => typeof t === 'string' && t.trim() !== '')) {
    throw new Error(`${BLOCKLIST_FILE} must be a JSON array of non-empty strings`);
  }
  return terms as string[];
}

