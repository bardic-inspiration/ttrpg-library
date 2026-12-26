// Text is stored as it is shown (docs/site/create.md#the-rules-text-editor): `parse(serialize(doc))` is `settle(doc)`, so nothing typed
// comes back changed or prints a mark nobody typed.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { markdownViolations } from '#lib/check/text.ts';
import { parse, serialize, settle, type DocNode } from '#site/lib/create/markdown-subset.ts';
import { schema } from '#site/lib/create/rules-text-schema.ts';
import { renderMarkdown } from '#site/lib/entries/markdown.ts';
import { randomDoc } from '../../support/random-doc.ts';

const SEEDS = 6000;

/** The characters of a document's text, chips as they are written. */
const typed = (node: DocNode): string =>
  node.type === 'text' ? node.text! : ['token', 'ref', 'slot'].includes(node.type) ? `{${String(node.attrs!.body)}}` : (node.content ?? []).map(typed).join('');
/** The text a reader sees. */
const seen = (html: string): string =>
  html.replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|#39|#123|#125|#8249|amp);/g, (_, name: string) => ({ lt: '<', gt: '>', quot: '"', '#39': "'", '#123': '{', '#125': '}', '#8249': '‹', amp: '&' })[name]!);

describe('any document', () => {
  it('reads back as it settles, is written the same again, and prints no mark nobody typed', () => {
    const failed: string[] = [];
    for (let seed = 1; seed <= SEEDS && failed.length < 8; seed++) {
      const doc = randomDoc(seed);
      schema.nodeFromJSON(doc).check();
      const settled = settle(doc);
      schema.nodeFromJSON(settled).check();
      const text = serialize(doc);
      const fail = (what: string) => failed.push(`seed ${seed}: ${what} ${JSON.stringify(text)}`);
      if (JSON.stringify(parse(text)) !== JSON.stringify(settled)) fail(`reads back as ${JSON.stringify(parse(text))}, not ${JSON.stringify(settled)}, from`);
      else if (serialize(parse(text)) !== text) fail('is written again as other text than');
      const printed = seen(renderMarkdown(text));
      const own = typed(doc);
      for (const mark of ['*', '_', '\\', '{', '}']) {
        if (printed.split(mark).length > own.split(mark).length) fail(`prints an extra ${mark} from`);
      }
    }
    expect(failed).toEqual([]);
  }, 30_000);

  it('with links and HTML in it reads back as it settles', () => {
    const failed: number[] = [];
    for (let seed = 1; seed <= 2000 && failed.length < 8; seed++) {
      const doc = randomDoc(seed, { links: true });
      if (JSON.stringify(parse(serialize(doc))) !== JSON.stringify(settle(doc))) failed.push(seed);
    }
    expect(failed).toEqual([]);
  }, 30_000);
});

const t = (text: string, ...marks: ('em' | 'strong')[]): DocNode => ({ type: 'text', text, ...(marks.length > 0 ? { marks: marks.map((type) => ({ type })) } : {}) });
const p = (...content: DocNode[]): DocNode => (content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' });
const br: DocNode = { type: 'hard_break', attrs: { soft: false } };
const ul = (...items: DocNode[][]): DocNode => ({ type: 'bullet_list', content: items.map((content) => ({ type: 'list_item', content })) });
const table = (...rows: DocNode[][]): DocNode => ({
  type: 'table',
  content: rows.map((row, r) => ({ type: 'table_row', content: row.map((content) => ({ type: r === 0 ? 'table_header' : 'table_cell', attrs: { align: null }, content: [content] })) })),
});
const stored = (...content: DocNode[]) => serialize({ type: 'doc', content });

describe('what is typed', () => {
  it.each<[string, DocNode[], string]>([
    ['a break ending a paragraph', [p(t('One'), br)], 'One'],
    ['a break ending a list item', [ul([p(t('One'), br)], [p(t('Two'))])], '- One\n- Two'],
    ['a break ending a cell', [table([p(t('A'), br)], [p(t('1'))])], '| A |\n|---|\n| 1 |'],
    ['a bold word and its space', [p(t('Big ', 'strong'), t('cat'))], '**Big** cat'],
    ['bold spaces alone', [p(t('a'), t('  ', 'strong'), t('b'))], 'a  b'],
    ['bold ending in a period before a letter', [p(t('End.', 'strong'), t('Next'))], '**End**.Next'],
    ['bold punctuation after a value chip', [p({ type: 'token', attrs: { body: 'pb' } }, t('/', 'strong'))], '{pb}/'],
    ['italic spaces and a number', [p(t(' '), t('2. x', 'em'))], ' *2. x*'],
    ['a number that starts a paragraph', [p(t('2. Second'))], '2\\. Second'],
    ['a number with a parenthesis', [p(t('1) First'))], '1\\) First'],
    ['a dash that starts a paragraph', [p(t('- no list'))], '\\- no list'],
    ['a marker after a break', [p(t('Then'), br, t('# one'))], 'Then\\\n\\# one'],
    ['spaces before a marker', [p(t('    > quoted'))], '\\> quoted'],
    ['a break in a cell', [table([p(t('A'), br, t('B'))], [p(t('1'))])], '| A B |\n|---|\n| 1 |'],
    ['braces', [p(t('a {set}'))], 'a &#123;set&#125;'],
    ['a slot in angle quotes', [p(t('‹x›'))], '&#8249;x›'],
    ['two tildes', [p(t('~~no~~'))], '\\~\\~no\\~\\~'],
    ['a break before what would head a table', [p(t('A'), br, t('-:'))], 'A\\\n\\-:'],
    ['an address', [p(t('See https://x.com/my_page*'))], 'See https\\://x.com/my\\_page\\*'],
    ['bold beside an address', [p(t('Note', 'strong'), t(' see https://x.com/my_page'))], '**Note** see https\\://x.com/my\\_page'],
    ['an address before a break', [p(t('See http://a.co'), br, t('on'))], 'See http\\://a.co\\\non'],
    ['an address with no scheme, and one for mail', [p(t('www.a.co or me@a.co'))], 'www\\.a.co or me\\@a.co'],
    ['a typed link', [p(t('[a_b](c_d)'))], '[a\\_b]\\(c\\_d)'],
    ['a typed image', [p(t('![a](b)'))], '![a]\\(b)'],
    ['typed HTML', [p(t('a <b>x</b>'))], 'a \\<b>x\\</b>'],
    ['two paragraphs in a list item', [ul([p(t('One')), p(t('More'))])], '- One\n\n  More'],
    ['blank paragraphs', [p(), p(t('One')), p(t('  '))], 'One'],
    ['two lists side by side', [ul([p(t('One'))]), p(), ul([p(t('Two'))])], '- One\n- Two'],
  ])('stores %s', (_name, content, text) => {
    expect(stored(...content)).toBe(text);
    expect(parse(text)).toEqual(settle({ type: 'doc', content }));
    expect(markdownViolations(text)).toEqual([]);
  });
});

describe('every library text', () => {
  const strings = (value: unknown): string[] =>
    typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];

  it('is stored as it was', () => {
    const root = join(process.cwd(), 'content');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json'));
    const changed: string[] = [];
    for (const file of files) {
      const entry = JSON.parse(readFileSync(join(root, file), 'utf8')) as unknown;
      // Text with markup in it: names, ids, and values aren't rules text. A directive belongs to a type with no create form.
      for (const text of strings(entry).filter((s) => /[\n*_{}\\~&<‹|]/.test(s) && !s.includes(':::'))) {
        const again = serialize(parse(text));
        // A newline that ends a file's text prints nothing and isn't kept.
        if (again !== text.replace(/\n+$/, '')) changed.push(`${file}: ${JSON.stringify(text)} → ${JSON.stringify(again)}`);
      }
    }
    expect(files.length).toBeGreaterThan(100);
    expect(changed.slice(0, 10)).toEqual([]);
  });
});
