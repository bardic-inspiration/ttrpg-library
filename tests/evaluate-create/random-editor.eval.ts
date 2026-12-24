// @vitest-environment happy-dom
// Lens A's random edits in the editor itself (issue #925): plays seeded sequences (`scripts/evaluate-create/random.ts`) against the real
// `RulesTextEditor` and checks after every edit what must always hold. It isn't part of `npm test`: known bugs break it.
//   npx vitest run --config tests/evaluate-create/vitest.config.ts random-editor
// SEED (first seed, 1), COUNT (sequences, 500), ALPHABET (`plain` or `odd`), TYPE (`creature` or `spell`), OUT (a JSON report).
// Run it four times at once with SEED=1, 501, … to cover 2,000. A replay is SEED=<the seed printed> COUNT=1.
import { expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { AllSelection, TextSelection } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { causeOf, edits, say, shrink, type Alphabet, type Edit } from '#scripts/evaluate-create/random.ts';
import RulesField from '#site/components/create/RulesField.tsx';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import { CREATURE_TOKENS, mentionFinder, mentionTerms, refChoices, refNames } from '#site/lib/create/editor-support.ts';
import { settle as settleDoc, type DocNode } from '#site/lib/create/markdown-subset.ts';
import { docFrom, schema, textFrom } from '#site/lib/create/rules-text-schema.ts';
import { snippetsFor, type Skeleton } from '#site/lib/create/skeletons.ts';
import { slotSpecs } from '#site/lib/create/slots.ts';
import { renderMarkdown } from '#site/lib/entries/markdown.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';

const RULESET = 'dnd-5e-2024';
const FIRST = Number(process.env.SEED ?? 1);
const COUNT = Number(process.env.COUNT ?? 500);
const ALPHABET = (process.env.ALPHABET ?? 'plain') as Alphabet;
const TYPE = process.env.TYPE ?? 'creature';
const OUT = process.env.OUT;
/** Edits to leave out, as `say` words them and separated by commas, so one known bug doesn't hide the rest: WITHOUT=Shift+Enter. */
const WITHOUT = new Set((process.env.WITHOUT ?? '').split(',').filter(Boolean));

const read = <T>(...p: string[]): T => JSON.parse(readFileSync(join(process.cwd(), ...p), 'utf8')) as T;
const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
const records = [{ type: 'condition', id: 'prone', name: 'Prone' }, { type: 'condition', id: 'poisoned', name: 'Poisoned' }, { type: 'spell', id: 'fireball', name: 'Fireball' }];
const derived = ruleset.derive('creature', read<{ stats: CreatureStats }>('content', RULESET, 'creature', 'troll.json').stats) as unknown as DerivedCreature;
const tokenText = TYPE === 'creature' ? (body: string) => {
  const { token } = parseToken(body, tables);
  return token ? renderToken(token, derived) : undefined;
} : undefined;
const refLabel = refNames(records, rules);
const names = new Map([...rules.map((r) => [r.key, r.name] as const), ...records.map((r) => [`${r.type}/${r.id}`, r.name] as const)]);
const env = {
  type: TYPE,
  tables,
  tokens: TYPE === 'creature' ? CREATURE_TOKENS : [],
  refs: (q: string) => refChoices(q, records, rules),
  refLabel,
  mentions: mentionFinder(mentionTerms(rules)),
  snippets: snippetsFor(read<Skeleton[]>('rulesets', RULESET, 'skeletons.json'), TYPE),
  slots: slotSpecs({ type: TYPE, rules, ...(tokenText && { tokenText }) }),
  ...(tokenText && { tokenText, derived }),
} as unknown as EditorEnv;

const host = document.createElement('div');
document.body.append(host);
const errors: string[] = [];
const realError = console.error;
console.error = (...args: unknown[]) => void errors.push(args.map(String).join(' ').slice(0, 300));

interface Field { text: string; view: EditorView }
let field: Field;
const viewOf = (): EditorView => (host.querySelector('.ProseMirror') as unknown as { pmViewDesc: { view?: EditorView } } & { editor?: EditorView }).editor!;

/** Mounts the field the forms use, over `text`; its value follows each change, as a form's draft does. */
async function mount(text: string): Promise<void> {
  field = { text } as Field;
  const draw = () => render(h(EditorEnvContext.Provider, { value: env }, h(RulesField, { label: 'Text', value: field.text === '' ? undefined : field.text, onChange: (next: string | undefined) => { field.text = next ?? ''; draw(); } })), host);
  await act(draw);
  field.view = viewOf();
  await act(() => field.view.focus());
}
const unmount = () => act(() => render(null, host));

// The view isn't on its element, so it's kept as ProseMirror makes one.
const { EditorView: View } = await import('prosemirror-view');
const update = View.prototype.updateState;
View.prototype.updateState = function (this: EditorView, state) {
  (this.dom as unknown as { editor: EditorView }).editor = this;
  return update.call(this, state);
};
const setProps = View.prototype.setProps;
View.prototype.setProps = function (this: EditorView, props) {
  (this.dom as unknown as { editor: EditorView }).editor = this;
  return setProps.call(this, props);
};

const settle = () => act(() => undefined);
const fire = (key: string, mods: readonly string[] = []): KeyboardEvent => new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, shiftKey: mods.includes('Shift'), ctrlKey: mods.includes('Control') });

/** A key as the browser gives it to the editor: its own handlers first, then what a browser does by itself. */
async function press(key: string, mods: readonly string[] = []): Promise<void> {
  const { view } = field;
  await act(() => {
    const event = fire(key, mods);
    view.dom.dispatchEvent(event);
    if (event.defaultPrevented) return;
    const { state } = view;
    const { $from, empty } = state.selection;
    if (key === 'Backspace' && empty && $from.parentOffset > 0) {
      const size = $from.nodeBefore!.isText ? 1 : $from.nodeBefore!.nodeSize;
      view.dispatch(state.tr.delete($from.pos - size, $from.pos));
    } else if (key === 'Delete' && empty && $from.parentOffset < $from.parent.content.size) {
      const size = $from.nodeAfter!.isText ? 1 : $from.nodeAfter!.nodeSize;
      view.dispatch(state.tr.delete($from.pos, $from.pos + size));
    }
  });
}
async function type(text: string): Promise<void> {
  for (const char of text) {
    await act(() => {
      const { view } = field;
      const { from, to } = view.state.selection;
      const plain = () => view.state.tr.insertText(char, from, to).scrollIntoView();
      if (!view.someProp('handleTextInput', (f) => f(view, from, to, char, plain))) view.dispatch(plain());
    });
  }
}
const at = (fraction: number): number => Math.round(fraction * field.view.state.doc.content.size);
const menuOpen = () => host.querySelector('.rte-menu [role="option"], .rte-menu .option-list__empty') !== null;
const chips = () => [...field.view.dom.querySelectorAll<HTMLElement>('.rte-chip')];
let clipboard: { html: string; text: string } | undefined;

async function play(edit: Edit): Promise<void> {
  // A chip's panel holds the keyboard while it's open, so the next edit starts by leaving it.
  await escapePanel();
  const { view } = field;
  switch (edit.do) {
    case 'type': return type(edit.text);
    case 'key':
      for (let i = 0; i < (edit.times ?? 1); i++) await press(edit.key, edit.mods);
      return;
    case 'caret': return act(() => view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at(edit.at))))));
    case 'select': return act(() => {
      const [a, b] = [at(edit.from), at(edit.to)].sort((x, y) => x - y) as [number, number];
      view.dispatch(view.state.tr.setSelection(TextSelection.between(view.state.doc.resolve(a), view.state.doc.resolve(b))));
    });
    case 'insert':
      await type(` ${edit.trigger}${edit.query}`);
      if (menuOpen()) await press('Enter');
      // The first slot of a phrase opens; it's left for a later edit to fill.
      return escapePanel();
    case 'abandon':
      await type(` ${edit.trigger}`);
      return press('Escape');
    case 'chip': {
      const chip = chips()[edit.nth];
      if (!chip) return;
      if (edit.how === 'remove') return act(() => chip.querySelector<HTMLButtonElement>('.rte-chip__remove')!.click());
      await act(() => chip.querySelector<HTMLElement>('.rte-chip__words')!.click());
      const panel = host.querySelector<HTMLElement>('.rte-menu--chip');
      if (!panel) return;
      if (edit.how === 'escape') return escapePanel();
      const form = panel.querySelector('form');
      if (form) await act(() => form.requestSubmit());
      else {
        const box = panel.querySelector('input');
        await act(() => void box?.dispatchEvent(fire('Enter')));
      }
      return escapePanel();
    }
    case 'cut':
    case 'copy': return act(() => {
      if (view.state.selection.empty) return;
      const { dom, text } = view.serializeForClipboard(view.state.selection.content());
      clipboard = { html: dom.innerHTML, text };
      if (edit.do === 'cut') view.dispatch(view.state.tr.deleteSelection().scrollIntoView());
    });
    case 'paste': return act(() => void (clipboard && view.pasteHTML(clipboard.html)));
    case 'reopen': {
      const { text } = field;
      await unmount();
      return mount(text);
    }
  }
}
async function escapePanel(): Promise<void> {
  const panel = host.querySelector<HTMLElement>('.rte-menu--chip');
  if (panel) await act(() => void panel.dispatchEvent(fire('Escape')));
}

// --- What a reader sees --------------------------------------------------------------------------------------------------------

type Run = { text: string; marks: string };
/** Blocks of marked text, whitespace folded and empty blocks dropped: what a reader could tell apart. */
const tidy = (blocks: Run[][]): string[] =>
  blocks
    .map((runs) => {
      const joined: Run[] = [];
      for (const run of runs) {
        const last = joined.at(-1);
        // A space reads the same bold or not.
        const marks = run.text.trim() === '' && run.text !== '' ? (last?.marks ?? run.marks) : run.marks;
        if (last?.marks === marks) last.text += run.text;
        else joined.push({ text: run.text, marks });
      }
      return joined.map((r) => ({ ...r, text: r.text.replace(/\s+/g, ' ') }));
    })
    .map((runs) => runs.map((r) => (r.marks ? `<${r.marks}>${r.text}</>` : r.text)).join('').replace(/\s+(<\/>)/g, '$1 ').replace(/(<[bi]+>)\s+/g, ' $1').replace(/\s+/g, ' ').trim())
    .filter((line) => line.replace(/<[^>]*>/g, '').trim() !== '');
const marked = (b: boolean, i: boolean) => `${b ? 'b' : ''}${i ? 'i' : ''}`;

/** The editor's document as it shows, chips as their stored tokens. */
function shown(doc: PMNode): string[] {
  const blocks: Run[][] = [];
  doc.descendants((node) => {
    if (!node.isTextblock) return true;
    const runs: Run[] = [];
    node.forEach((child) => {
      const marks = marked(child.marks.some((m) => m.type.name === 'strong'), child.marks.some((m) => m.type.name === 'em'));
      runs.push({ marks, text: child.isText ? child.text! : child.type.name === 'hard_break' ? '\n' : child.type.name === 'ref' ? refLabel(String(child.attrs.body))! : child.type.name === 'slot' ? `‹${String(child.attrs.body).split(':')[2]}›` : `${tokenText?.(String(child.attrs.body)) ?? child.attrs.body}` });
    });
    blocks.push(runs);
    return false;
  });
  return tidy(blocks);
}
/** Stored text as the sheet and the detail page print it: the site's own renderer. */
function printed(text: string): string[] {
  const root = document.createElement('div');
  root.innerHTML = renderMarkdown(tokenText ? text.replace(/\{((?!ref:|slot:)[^{}]*)\}/g, (raw, body: string) => tokenText(body) ?? raw) : text, { names, ruleset: RULESET });
  const blocks: Run[][] = [];
  const walk = (node: Node, runs: Run[], b: boolean, i: boolean): Run[] => {
    let now = runs;
    node.childNodes.forEach((child) => {
      if (child.nodeType === 3) now.push({ text: child.textContent!, marks: marked(b, i) });
      else if (child instanceof HTMLElement) {
        const tag = child.tagName;
        if (tag === 'BR') now.push({ text: '\n', marks: '' });
        else if (['P', 'LI', 'TD', 'TH', 'CAPTION', 'PRE', 'BLOCKQUOTE', 'UL', 'OL', 'HR'].includes(tag)) {
          blocks.push(now);
          now = walk(child, [], b, i);
          blocks.push(now);
          now = [];
        } else now = walk(child, now, b || tag === 'STRONG', i || tag === 'EM');
      }
    });
    return now;
  };
  blocks.push(walk(root, [], false, false));
  return tidy(blocks);
}
const structure = (doc: PMNode): string => {
  const names: string[] = [];
  doc.descendants((node) => {
    if (node.type.name.endsWith('_list') || node.type.name === 'table') names.push(node.type.name);
  });
  return names.join();
};
const bare = (lines: string[]) => lines.map((l) => l.replace(/<\/?[bi]*>/g, '').replace(/\s+/g, '')).join('¶');
const flat = (lines: string[]) => bare(lines).replace(/¶/g, '');

/** The rules broken now, each as a class and what was seen. */
async function broken(typed: boolean): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const { state } = field.view;
  const text = textFrom(state.doc);
  /** The document as it is stored: the form the editor takes when focus leaves it. */
  const doc = schema.nodeFromJSON(settleDoc(state.doc.toJSON() as DocNode));
  if (text.replace(/\s/g, '') !== field.text.replace(/\s/g, '')) out['saved-differs'] = `saved ${JSON.stringify(field.text)}, editor holds ${JSON.stringify(text)}`;
  const a = shown(doc);
  const b = printed(text);
  const see = `shows ${JSON.stringify(a)}, prints ${JSON.stringify(b)}, stored ${JSON.stringify(text)}`;
  if (flat(a) !== flat(b)) out['prints-other-text'] = see;
  else if (bare(a) !== bare(b)) out['prints-other-blocks'] = see;
  else if (a.join('¶').replace(/\s/g, '') !== b.join('¶').replace(/\s/g, '')) out['prints-other-marks'] = see;
  const reopened = docFrom(text);
  const again = textFrom(reopened);
  if (again !== text) out[again.replace(/\s/g, '') === text.replace(/\s/g, '') ? 'resave-moves-space' : 'resave-changes-text'] = `${JSON.stringify(text)} → ${JSON.stringify(again)}`;
  if (flat(shown(reopened)) !== flat(a)) out['reopens-as-other-text'] = `shows ${JSON.stringify(a)}, reopens as ${JSON.stringify(shown(reopened))}`;
  else if (structure(reopened) !== structure(doc)) out['reopens-as-other-lists'] = `${structure(doc) || 'none'} → ${structure(reopened) || 'none'}, stored ${JSON.stringify(text)}`;
  if (!typed) {
    const raw = /[{}\\]|undefined|NaN|\*/.exec(b.join('¶'));
    if (raw) out['prints-raw-syntax'] = `${JSON.stringify(raw[0])} in ${JSON.stringify(b)}, stored ${JSON.stringify(text)}`;
  }
    if (host.querySelectorAll('.rte-menu').length > 1) out['two-menus'] = 'more than one menu open';
  if (!host.querySelector('.rte-menu') && !field.view.dom.contains(document.activeElement) && document.activeElement !== field.view.dom) out['focus-lost'] = `focus on ${document.activeElement?.tagName}`;
  if (errors.length) out['error'] = errors.splice(0).join(' | ');
  return out;
}

/** After the sequence: both menus open where the caret is, and undoing everything and redoing it comes back to the same document. */
async function ending(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const trigger of ['/', '@']) {
    const before = field.view.state.doc;
    await act(() => {
      const { view } = field;
      if (!view.state.selection.empty || view.state.selection instanceof AllSelection) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.selection.$to, -1)));
    });
    await type(` ${trigger}`);
    if (!menuOpen()) out['menu-stuck'] = `no menu after " ${trigger}" in ${JSON.stringify(textFrom(field.view.state.doc))}`;
    await press('Backspace');
    await press('Backspace');
    if (textFrom(field.view.state.doc).replace(/\s/g, '') !== textFrom(before).replace(/\s/g, '')) out['trigger-not-undone'] = 'typing a trigger and deleting it changed the text';
  }
  const last = field.view.state.doc;
  let steps = 0;
  for (; steps < 400; steps++) {
    const now = field.view.state.doc;
    await press('z', ['Control']);
    if (field.view.state.doc.eq(now)) break;
  }
  for (let i = 0; i <= steps; i++) await press('y', ['Control']);
  if (!field.view.state.doc.eq(last)) out['redo-differs'] = `${JSON.stringify(textFrom(last))} → ${JSON.stringify(textFrom(field.view.state.doc))}`;
  return out;
}

/** Plays a sequence and returns the first break of each rule. */
async function run(list: Edit[]): Promise<Record<string, { step: number; saw: string }>> {
  const found: Record<string, { step: number; saw: string }> = {};
  clipboard = undefined;
  errors.length = 0;
  const note = (step: number, saw: Record<string, string>) => {
    if (Object.keys(saw).length === 0) return;
    const text = field.view.isDestroyed ? field.text : textFrom(field.view.state.doc);
    const cause = causeOf(text, printed(text).join('\n'));
    for (const [rule, what] of Object.entries(saw)) found[ABOUT_TEXT.has(rule) ? `${rule}/${cause}` : rule] ??= { step, saw: what };
  };
  await mount('');
  for (const [i, edit] of list.entries()) {
    try {
      await play(edit);
      await settle();
      note(i, await broken(ALPHABET === 'odd'));
    } catch (error) {
      note(i, { threw: String(error).slice(0, 300) });
      break;
    }
  }
  try {
    if (!found.threw) note(list.length, await ending());
  } catch (error) {
    note(list.length, { threw: String(error).slice(0, 300) });
  }
  await unmount();
  return found;
}

const ABOUT_TEXT = new Set(['prints-other-text', 'prints-other-blocks', 'prints-other-marks', 'prints-raw-syntax', 'resave-changes-text', 'reopens-as-other-text', 'reopens-as-other-lists', 'saved-differs']);
const EXAMPLES = Number(process.env.EXAMPLES ?? 6);
it('holds its rules through random edits', async () => {
  const rulesBroken: Record<string, { sequences: number; seeds: number[]; tries?: number; examples: { seed: number; edits: string[]; saw: string }[] }> = {};
  let failing = 0;
  /** Sequences that broke something other than where blank space sits. */
  let serious = 0;
  for (let seed = FIRST; seed < FIRST + COUNT; seed++) {
    if (process.env.TRACE) writeFileSync(process.env.TRACE, `${seed} ${Math.round(process.memoryUsage().rss / 1e6)}MB\n`, { flag: 'a' });
    const list = edits(seed, undefined, ALPHABET).filter((edit) => !WITHOUT.has(say(edit)));
    const found = await run(list);
    if (Object.keys(found).length) failing++;
    if (Object.keys(found).some((rule) => rule !== 'resave-moves-space')) serious++;
    for (const [rule, { step }] of Object.entries(found)) {
      const entry = (rulesBroken[rule] ??= { sequences: 0, seeds: [], examples: [] });
      entry.sequences++;
      if (entry.seeds.length < 40) entry.seeds.push(seed);
      if (entry.examples.length < EXAMPLES && (entry.tries = (entry.tries ?? 0) + 1) <= EXAMPLES * 4) {
        const small = await shrink(list.slice(0, step + 1), async (l) => rule in (await run(l)));
        const words = small.map(say);
        // Each kind of sequence once: two that differ only in what was typed are one cause.
        if (!entry.examples.some((e) => e.edits.map((w) => w.split(' ')[0]).join() === words.map((w) => w.split(' ')[0]).join())) {
          entry.examples.push({ seed, edits: words, saw: (await run(small))[rule]?.saw ?? 'gone once shrunk' });
        }
      }
    }
  }
  const report = { type: TYPE, alphabet: ALPHABET, without: [...WITHOUT], seeds: [FIRST, FIRST + COUNT - 1], sequences: COUNT, failing, serious, rules: rulesBroken };
  if (OUT) {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify(report, null, 1));
  console.error = realError;
  expect(Object.keys(rulesBroken), `${failing} of ${COUNT} sequences broke a rule`).toEqual([]);
}, 1_800_000);
