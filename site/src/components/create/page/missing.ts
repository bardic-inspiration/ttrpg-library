// Whether a problem only says a value isn't there yet (docs/site/create.md#problems): the form already prompts for it, so it
// isn't marked as wrong.
import type { Draft } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { locate } from '../problem-text.ts';

const ASKS = /: missing$|^missing\b|: missing\b|fewer than 1 (?:characters|properties|items)$|slot is still to fill$/;
const PATH = /^((?:stats|name|summary|description|author)(?:[.[][^:]*)?): /;

const empty = (value: unknown): boolean =>
  value === undefined || value === null || (typeof value === 'string' && !value.trim()) || (typeof value === 'object' && Object.keys(value).length === 0);

export function isMissing(message: string, draft: Draft): boolean {
  const located = locate(message);
  if (ASKS.test(located)) return true;
  const path = PATH.exec(located)?.[1];
  if (!path) return false;
  const value = path
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .reduce<unknown>((held, key) => (held && typeof held === 'object' ? (held as Record<string, unknown>)[key] : undefined), draft);
  return empty(value);
}
