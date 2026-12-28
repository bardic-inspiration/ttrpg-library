// Directives in text (docs/content-model.md#directives): the parser, the registry, per-type
// permission, and the validation errors.
import { rm } from 'node:fs/promises';
import { afterEach, describe, expect, it } from 'vitest';
import { listTimelines, splitDirectives } from '#lib/directives/parse.ts';
import { directive, loadRegistry, parseRegistry, textDirectivesProblems, typeDirectives } from '#lib/directives/registry.ts';
import { validateLibrary } from '#scripts/validate/index.ts';
import { checkMarkdown } from '#lib/check/text.ts';
import { cinderHound, tempLibrary } from '#tests/support/helpers.ts';

describe('splitDirectives', () => {
  it('splits text, a directive, and text, with its flag and key="value" options', () => {
    const { segments, problems } = splitDirectives('Before.\n\n:::callout title="Mind the bell" numbers\nBody {ref:spell/frost-lance}.\n:::\n\nAfter.');
    expect(problems).toEqual([]);
    expect(segments).toEqual([
      { kind: 'markdown', text: 'Before.\n' },
      { kind: 'directive', name: 'callout', options: { title: 'Mind the bell', numbers: true }, body: 'Body {ref:spell/frost-lance}.', line: 3 },
      { kind: 'markdown', text: '\nAfter.' },
    ]);
  });

  it('leaves text with no directive as one markdown segment', () => {
    expect(splitDirectives('Just text.')).toEqual({ segments: [{ kind: 'markdown', text: 'Just text.' }], problems: [] });
  });

  it.each([
    ['an unclosed directive', ':::timeline\n- a\n- b', /line 1: the directive "timeline" is never closed/],
    ['a nested directive', ':::callout\n:::timeline\n- a\n:::\n:::', /line 2: a directive can't nest another/],
    ['a stray closing line', 'Text\n:::', /line 2: a closing ::: has no directive open/],
    ['a malformed opening line', '::: timeline\nx\n:::', /line 1: malformed directive line/],
    ['malformed options', ':::callout title=Bell\nx\n:::', /line 1: malformed directive options/],
    ['a repeated option', ':::timeline numbers numbers\n- a\n:::', /the option "numbers" is given twice/],
  ])('reports %s', (_label, text, pattern) => {
    expect(splitDirectives(text).problems).toContainEqual(expect.stringMatching(pattern));
  });
});

describe('listTimelines', () => {
  it('turns a list into a timeline between its intro and outro', () => {
    const segments = listTimelines('Intro.\n\n- one\n- two\n\nOutro.');
    expect(segments.map((s) => s.kind)).toEqual(['markdown', 'directive', 'markdown']);
    expect(segments[1]).toMatchObject({ name: 'timeline', options: {}, body: '- one\n- two' });
    expect(segments[0]).toEqual({ kind: 'markdown', text: 'Intro.' });
    expect(segments[2]).toEqual({ kind: 'markdown', text: 'Outro.' });
  });

  it('takes a numbered list, and each of two lists', () => {
    const segments = listTimelines('1. a\n2. b\n\nBetween.\n\n- c\n- d');
    expect(segments.map((s) => s.kind)).toEqual(['directive', 'markdown', 'directive']);
    expect(segments[0]).toMatchObject({ body: '1. a\n2. b' });
  });

  it('leaves a one-item list as markdown', () => {
    expect(listTimelines('Text.\n\n- only')).toEqual([{ kind: 'markdown', text: 'Text.\n\n- only' }]);
  });

  it('keeps a nested list inside its item', () => {
    const segments = listTimelines('- a\n  - a1\n  - a2\n- b');
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({ kind: 'directive', body: '- a\n  - a1\n  - a2\n- b' });
  });

  it('leaves text with no list unchanged', () => {
    expect(listTimelines('One.\n\nTwo.')).toEqual([{ kind: 'markdown', text: 'One.\n\nTwo.' }]);
  });
});

describe('the directive registry', () => {
  it('loads its directives', () => {
    expect(directive('timeline')).toEqual({ options: { numbers: 'flag' }, body: 'list' });
    expect(directive('callout')).toEqual({ options: { title: 'text' }, body: 'markdown' });
    expect(directive('toString')).toBeUndefined();
    expect(Object.keys(loadRegistry()).sort()).toEqual(['callout', 'preview-list', 'timeline']);
  });

  it.each([
    ['a non-object', [], /must be an object/],
    ['a bad body', { x: { options: {}, body: 'html' } }, /"x".body must be/],
    ['a bad option kind', { x: { options: { a: 'number' }, body: 'list' } }, /options\.a must be "flag" or "text"/],
    ['missing options', { x: { body: 'list' } }, /"x".options must be an object/],
    ['an unknown key', { x: { options: {}, body: 'list', extra: 1 } }, /unknown key "extra"/],
    ['a bad name', { 'X!': { options: {}, body: 'list' } }, /isn't a valid directive name/],
  ])('rejects %s', (_label, data, pattern) => {
    expect(() => parseRegistry(data)).toThrow(pattern);
  });

  it('reads a type\'s permission, and fails an unknown name', () => {
    const config = { r: { types: { encounter: { textDirectives: { allow: ['timeline'], lists: ['dm-guide'] } }, spell: {} } } };
    expect(typeDirectives(config, 'r', 'encounter')).toEqual({ allow: new Set(['timeline']), lists: new Set(['dm-guide']) });
    expect(typeDirectives(config, 'r', 'spell')).toEqual({ allow: new Set(), lists: new Set() });
    expect(textDirectivesProblems('r.types.x', { allow: ['sparkle'] })).toEqual(['r.types.x.textDirectives.allow: unknown directive "sparkle"']);
    expect(textDirectivesProblems('r.types.x', { allow: 'timeline' })).toHaveLength(1);
  });
});

describe('checkMarkdown with directives', () => {
  const allowed = new Set(['timeline', 'callout', 'preview-list']);
  const run = (text: string, set: ReadonlySet<string> = allowed) => checkMarkdown('stats.parts[0].text', text, set);

  it('passes a valid preview-list table', () => {
    expect(run(':::preview-list noun="anomaly"\n| Name | Note |\n|---|---|\n| One | First. |\n:::')).toEqual([]);
  });

  it('passes a valid timeline and callout', () => {
    expect(run(':::timeline numbers\n1. a\n2. b\n:::\n\n:::callout title="Note"\nSome **bold** text.\n:::')).toEqual([]);
  });

  it.each<[string, string, RegExp, Set<string>?]>([
    ['an unknown directive', ':::sparkle\nx\n:::', /directive "sparkle".*not a known directive/],
    ['a disallowed directive', ':::callout\nx\n:::', /directive "callout".*not allowed/, new Set(['timeline'])],
    ['an unknown option', ':::callout size="big"\nx\n:::', /unknown option "size"/],
    ['an option named like an object property', ':::callout constructor\nx\n:::', /unknown option "constructor"/],
    ['a flag given a value', ':::timeline numbers="yes"\n- a\n:::', /"numbers" is a flag and takes no value/],
    ['a text option as a flag', ':::callout title\nx\n:::', /"title" needs a value/],
    ['an unclosed directive', ':::callout\nx', /never closed/],
    ['a nested directive', ':::callout\n:::callout\nx\n:::\n:::', /can't nest/],
    ['a timeline body that is not a list', ':::timeline\nJust text.\n:::', /exactly one list/],
    ['a timeline body of a list and text', ':::timeline\n- a\n\nMore.\n:::', /exactly one list/],
    ['a preview-list body that is not a table', ':::preview-list\n- a\n- b\n:::', /exactly one table/],
    ['a preview-list table with a short row', ':::preview-list\n| A | B |\n|---|---|\n| x |\n:::', /table row 1 has 1 cell/],
    ['an empty body', ':::callout\n\n:::', /empty body/],
    ['a heading in a body', ':::callout\n# Head\n:::', /a heading is not allowed/],
  ])('fails %s with the field path', (_label, text, pattern, set) => {
    const messages = run(text, set);
    expect(messages).toContainEqual(expect.stringMatching(pattern));
    expect(messages.every((m) => m.startsWith('stats.parts[0].text: '))).toBe(true);
  });

  it('fails every directive when none is allowed', () => {
    expect(checkMarkdown('description', ':::timeline\n- a\n:::')).toContainEqual(expect.stringMatching(/not allowed/));
  });
});

describe('directives in entries', () => {
  const temps: string[] = [];
  afterEach(async () => {
    await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });
  const encounter = (parts: object[], extra: Record<string, unknown> = {}) => ({
    ruleset: 'dnd-5e-2024',
    source: 'Test source',
    author: 'tester',
    type: 'encounter',
    id: 'bell-round',
    name: 'Bell Round',
    summary: 'A short test encounter.',
    ...extra,
    stats: { parts },
    meta: { createdAt: '2026-11-27', source: { kind: 'manual' } },
  });
  const errorsOf = async (entries: Record<string, any>[]) => {
    const lib = await tempLibrary(entries);
    temps.push(lib.repo);
    return (await validateLibrary(lib.content)).errors.map((e) => e.message);
  };

  it('accepts directives in an encounter\'s stats text', async () => {
    const messages = await errorsOf([encounter([{ part: 'dm-guide', text: ':::timeline numbers\n1. The bell rings.\n2. Everyone draws.\n:::' }])]);
    expect(messages.filter((m) => /directive|:::/.test(m))).toEqual([]);
  });

  it('fails a directive in an encounter\'s description (envelope text)', async () => {
    const messages = await errorsOf([encounter([{ part: 'dm-guide', text: 'Plain.' }], { description: ':::callout\nx\n:::' })]);
    expect(messages).toContainEqual(expect.stringMatching(/^description: directive "callout".*not allowed/));
  });

  it('fails a directive in a description part or a sequence field, which render no directives', async () => {
    const messages = await errorsOf([
      encounter([
        { part: 'description', text: ':::callout\nx\n:::' },
        { part: 'sequence', example: ':::timeline\n- a\n- b\n:::' },
      ]),
    ]);
    expect(messages).toContainEqual(expect.stringMatching(/^stats\.parts\[0\]\.text: directive "callout".*not allowed/));
    expect(messages).toContainEqual(expect.stringMatching(/^stats\.parts\[1\]\.example: directive "timeline".*not allowed/));
  });

  it("fails a directive in a creature's text", async () => {
    const hound = await cinderHound();
    hound.stats.traits[0].text = ':::callout\nx\n:::';
    const messages = await errorsOf([hound]);
    expect(messages).toContainEqual(expect.stringMatching(/^stats\.traits\[0\]\.text: directive "callout".*not allowed/));
  });

  it('resolves a {ref:…} in a directive body into the entry\'s refs', async () => {
    const hound = await cinderHound();
    const lib = await tempLibrary([hound, encounter([{ part: 'dm-guide', text: ':::callout\nWatch the {ref:creature/cinder-hound}.\n:::' }])]);
    temps.push(lib.repo);
    const result = await validateLibrary(lib.content);
    const found = result.entries.find((e) => e.entry.id === 'bell-round');
    expect(found?.refs).toContainEqual({ path: 'stats.parts[0].text', key: 'creature/cinder-hound' });
    expect(result.entries.find((e) => e.entry.id === 'cinder-hound')?.refBy).toContainEqual({ path: 'stats.parts[0].text', key: 'encounter/bell-round' });
  });
});
