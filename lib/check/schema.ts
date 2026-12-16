// The schema stage's pure parts (docs/content-model.md#entry-envelope, docs/rulesets.md#the-ruleset-module): Ajv with JSON Schema draft 2020-12.
// Node-free, so the create forms run the same validation in the browser.

import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';

// ajv-formats ships CommonJS; under NodeNext its default import is the module object.
const addFormats = addFormatsModule as unknown as typeof addFormatsModule.default;

/** Markdown-subset strings seen by the validation in progress, by JSON pointer. */
let markdownTexts: Map<string, string> | undefined;

export function newAjv(): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
  addFormats(ajv, ['date']);
  // `"markdownSubset": true` marks a string as markdown-subset text (docs/content-model.md#text-fields). It
  // never fails; it records where those strings are so the text check can run
  // after the schema stage passes (docs/rulesets/dnd-5e-2024.md#consistency-checks).
  ajv.addKeyword({
    keyword: 'markdownSubset',
    schemaType: 'boolean',
    validate: (on: boolean, data: unknown, _parent?: unknown, cxt?: { instancePath: string }) => {
      if (on && typeof data === 'string' && cxt) markdownTexts?.set(cxt.instancePath, data);
      return true;
    },
  });
  // `"display": "chip"` says how a field reads on cards and in filters (docs/content-model.md#display).
  // It never affects an entry; loadRuleset checks where it sits.
  ajv.addKeyword('display');
  return ajv;
}

/**
 * Runs `validate` on `data` and returns whether it passed, with every string
 * the schema marks `markdownSubset`, as paths rooted at `prefix`.
 */
export function validateWithText(
  validate: ValidateFunction,
  data: unknown,
  prefix = '',
): { valid: boolean; texts: { path: string; text: string }[] } {
  markdownTexts = new Map();
  try {
    const valid = validate(data) as boolean;
    return { valid, texts: [...markdownTexts].map(([pointer, text]) => ({ path: toPath(prefix, pointer), text })) };
  } finally {
    markdownTexts = undefined;
  }
}

/** `/stats/actions/0/range` → `stats.actions[0].range`. */
function toPath(prefix: string, pointer: string): string {
  let path = prefix;
  for (const part of pointer.split('/').slice(1)) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
    path += /^\d+$/.test(key) ? `[${key}]` : path ? `.${key}` : key;
  }
  return path;
}

/** Ajv errors as readable messages, rooted at `prefix` (such as `stats`). */
export function formatErrors(errors: ErrorObject[] | null | undefined, prefix = ''): string[] {
  const messages = new Set<string>();
  for (const error of errors ?? []) {
    // `if` only says the `then` branch failed; the branch's own errors say why.
    if (error.keyword === 'if') continue;
    const path = toPath(prefix, error.instancePath);
    const at = (p: string) => p || '(entry)';
    switch (error.keyword) {
      case 'additionalProperties': {
        const key = String(error.params.additionalProperty);
        messages.add(`${at(path ? `${path}.${key}` : key)}: unknown key`);
        break;
      }
      case 'required':
        messages.add(`${at(path)}: missing required key "${String(error.params.missingProperty)}"`);
        break;
      case 'enum':
        messages.add(`${at(path)}: must be one of ${(error.params.allowedValues as unknown[]).map((v) => JSON.stringify(v)).join(', ')}`);
        break;
      case 'false schema':
        messages.add(`${at(path)}: not allowed here`);
        break;
      default:
        messages.add(`${at(path)}: ${error.message ?? error.keyword}`);
    }
  }
  return [...messages];
}
