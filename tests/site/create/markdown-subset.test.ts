// The editor's markdown subset reader and writer (docs/site/create.md#the-rules-text-editor): every prose field of the library survives
// `serialize(parse())`, so the editor never changes text it only opened.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse, serialize } from '#site/lib/create/markdown-subset.ts';
import { runChecks } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { checkBundle, RULESET } from './helpers.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';

const round = (text: string) => serialize(parse(text));

describe('the subset', () => {
  it.each([
    'A paragraph.\n\nAnother, with **bold**, *italic*, and ***both***.',
    '***Using a Higher-Level Spell Slot.*** The damage rises by {dmg:1d6}.',
    '- One\n- Two with {dc:con} and {ref:glossary/prone}',
    '1. First\n2. Second',
    'Line one\\\nline two',
    'Before.\n\n| Roll | Result |\n|---|---|\n| 1 | Good |\n| 2 | Bad |\n\nAfter.',
    '| A | B |\n|:---|---:|\n| x | y |',
    'Escaped \\* star.',
    '| A | B |\n|---|---|\n| a \\| b | c |',
    'Intro:\n- one\n- two\n\nNext paragraph.',
  ])('keeps %j', (text) => {
    expect(round(text)).toBe(text);
  });

  it('reads a run-in heading as bold inside italic, and tokens as atoms', () => {
    const doc = parse('***Lead.*** Take {pb}.');
    const para = doc.content![0]!;
    expect(para.content![0]!.marks!.map((m) => m.type)).toEqual(['em', 'strong']);
    expect(para.content!.some((n) => n.type === 'token' && n.attrs!.body === 'pb')).toBe(true);
  });

  it('reads an empty text as one empty paragraph', () => {
    expect(parse('')).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(round('')).toBe('');
  });
});

describe('the library', () => {
  const texts: { where: string; text: string }[] = [];
  const root = process.cwd();
  void root;
  it('has prose fields in every entry type, each unchanged by a round trip', () => {
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    for (const type of ['creature', 'spell', 'item']) {
      const dir = join(root, 'content', RULESET, type);
      for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
        const entry = JSON.parse(readFileSync(join(dir, file), 'utf8'));
        for (const { path, text } of runChecks(entry, context).texts) texts.push({ where: `${type}/${file} ${path}`, text });
      }
    }
    expect(texts.length).toBeGreaterThan(2000);
    const changed = texts.filter(({ text }) => round(text) !== text).map(({ where }) => where);
    expect(changed).toEqual([]);
  });
});
