// Seeded random editor documents (docs/site/create.md#the-rules-text-editor): any shape the editor's schema holds, with
// text made of what Markdown and the tokens give a meaning. A failure replays from its seed.
import { rng } from '#scripts/evaluate-create/random.ts';
import type { DocMark, DocNode } from '#site/lib/create/markdown-subset.ts';

const WORDS = [
  'a', 'Heading', 'the target', 'takes', '1', '2.', '12)', '.', ',', ':', '!', '(', ')', '"', '-', '+', '*', '**', '_', '\\', '|', '`', '#', '##', '>', '=', '---',
  '{', '}', '‹', '›', '‹x›', '~', '~~', '&', '&amp;', '&#123;', '[', ']', '[x]', '[a]:', '<', '<b>', '<!--', '😀', ' ', ' ', ' ', ' ', ' ', '    ', '\u00a0', ':::',
];
/** What Markdown reads as a link or as HTML, which the subset leaves out. */
const LINKS = ['https://x.com/my_page*', 'www.x.com/a_b', 'me_too@x.com', '[a_b](c_d)', '![a_b](c)', '<https://x.com/a_b>', '<b title="a_b">'];
const ATOMS: DocNode[] = [
  { type: 'token', attrs: { body: 'dmg:1d6' } },
  { type: 'ref', attrs: { body: 'ref:condition/prone' } },
  { type: 'slot', attrs: { body: 'slot:text:Ability' } },
];

/** `links` adds links and HTML to the words, which the validator refuses but a draft may hold. */
export function randomDoc(seed: number, { links = false } = {}): DocNode {
  const next = rng(seed);
  const words = links ? [...WORDS, ...LINKS, ...LINKS] : WORDS;
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)]!;
  const some = <T>(most: number, make: () => T, least = 0): T[] => Array.from({ length: least + Math.floor(next() * (most - least + 1)) }, make);
  const inline = (): DocNode[] => {
    let marks: DocMark[] = [];
    return some(8, () => {
      if (next() < 0.35) marks = [...(next() < 0.35 ? [{ type: 'em' as const }] : []), ...(next() < 0.35 ? [{ type: 'strong' as const }] : [])];
      const marked = marks.length > 0 ? { marks } : {};
      const roll = next();
      if (roll < 0.08) return { type: 'hard_break', attrs: { soft: next() < 0.3 }, ...marked };
      if (roll < 0.18) return { ...pick(ATOMS), ...marked };
      return { type: 'text', text: pick(words), ...marked };
    });
  };
  const paragraph = (): DocNode => {
    const content = inline();
    return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
  };
  const table = (): DocNode => {
    const columns = 1 + Math.floor(next() * 3);
    const align = Array.from({ length: columns }, () => pick([null, null, 'left', 'right', 'center']));
    const row = (type: string): DocNode => ({ type: 'table_row', content: align.map((a) => ({ type, attrs: { align: a }, content: [paragraph()] })) });
    return { type: 'table', content: [row('table_header'), ...some(2, () => row('table_cell'))] };
  };
  const list = (depth: number): DocNode => {
    const ordered = next() < 0.4;
    const attrs = { ...(ordered ? { order: pick([1, 1, 3, 10]) } : {}), attached: next() < 0.3 };
    const content = some(3, () => ({ type: 'list_item', content: [paragraph(), ...(depth < 2 ? some(next() < 0.35 ? 2 : 0, () => block(depth + 1)) : [])] }), 1);
    return { type: ordered ? 'ordered_list' : 'bullet_list', attrs, content };
  };
  const block = (depth: number): DocNode => {
    const roll = next();
    return roll < 0.55 ? paragraph() : roll < 0.85 ? list(depth) : table();
  };
  return { type: 'doc', content: some(4, () => block(0), 1) };
}
