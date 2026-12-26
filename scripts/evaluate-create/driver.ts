// Drives the built create page as an author would (issue #925): opens lines, types, picks from lists and menus, and reads back what the
// page would save. The rebuild, grid, `/` menu, tools, and random runs share it, and the other lenses can too:
//   const lab = await openLab(); const form = await lab.form('spell'); await form.name('Ember Lance'); … await lab.close();
// It never writes a draft's data itself: everything goes through a control on the page. Needs `npm run build` first.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from 'playwright';
import { launchChromium } from '../browser/index.ts';
import { serveSite, type SiteServer } from '../serve/index.ts';
import { cardOf, caseUrl } from './cases.ts';

export const ROOT = process.cwd();
export const readJson = <T>(...path: string[]): T => JSON.parse(readFileSync(join(ROOT, ...path), 'utf8')) as T;
export interface EntryFile { type: string; id: string; name: string; summary: string; description?: string | null; stats: Record<string, unknown>; [key: string]: unknown }
export const entryFile = (type: string, id: string): EntryFile => readJson('content', 'dnd-5e-2024', type, `${id}.json`);

/** Where the page keeps a guest's name (`AUTHOR_STORAGE_KEY`). */
const AUTHOR_KEY = 'ttrpg-library:author';

export interface Lab {
  url: string;
  browser: Browser;
  /** A create page in a browser profile of its own: blank, or a copy of `id`. */
  form(type: string, id?: string, options?: { width?: number; phone?: boolean; author?: string }): Promise<Form>;
  close(): Promise<void>;
}

export async function openLab(): Promise<Lab> {
  const server: SiteServer = await serveSite(join(ROOT, 'site/dist'));
  const browser = await launchChromium();
  return {
    url: server.url,
    browser,
    form: async (type, id, { width = 1440, phone = false, author = 'evaluator' } = {}) => {
      const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 }, permissions: ['clipboard-read', 'clipboard-write'], ...(phone && { hasTouch: true, isMobile: true }) });
      // A guest's name, typed once and remembered.
      if (author) await context.addInitScript(`localStorage.getItem(${JSON.stringify(AUTHOR_KEY)}) ?? localStorage.setItem(${JSON.stringify(AUTHOR_KEY)}, ${JSON.stringify(author)})`);
      const page = await context.newPage();
      const form = new Form(page, context, type);
      await page.goto(caseUrl(server.url, { type, ...(id && { id }) }));
      await form.ready();
      return form;
    },
    close: async () => {
      await browser.close();
      await server.close();
    },
  };
}

/** Text a reader should never see, unless the author typed it. */
export const RAW_SYNTAX = /[{}\\]|\bundefined\b|\bNaN\b|\[object |\*\*|(?:condition|glossary|spell|equipment|feat|class|species-trait|class-feature)\/[a-z]/;

export class Form {
  readonly errors: string[] = [];
  constructor(readonly page: Page, readonly context: BrowserContext, readonly type: string) {
    page.setDefaultTimeout(4000);
    page.on('pageerror', (e) => this.errors.push(`error: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/favicon|ERR_INTERNET|ERR_NAME|Failed to load resource/.test(m.text())) this.errors.push(`console: ${m.text().slice(0, 300)}`);
    });
  }
  async ready(): Promise<void> {
    await this.page.waitForSelector('.create-header', { timeout: 20000 });
  }
  close = () => this.context.close();

  /** What the page would save now: the Problems dialog prints the entry's JSON. */
  async entry(): Promise<EntryFile> {
    return JSON.parse(await this.page.locator('.create-json').first().textContent() ?? '{}') as EntryFile;
  }
  /** The stored record, components and all, from the browser's storage. */
  async stored(): Promise<{ entry: EntryFile; components: EntryFile[] }[]> {
    return this.page.evaluate(`(() => {
      const out = [];
      const visit = (v) => {
        if (!v || typeof v !== 'object') return;
        if (v.entry && v.entry.stats) { out.push({ entry: v.entry, components: v.components ?? [] }); return; }
        Object.values(v).forEach(visit);
      };
      for (let i = 0; i < localStorage.length; i++) { try { visit(JSON.parse(localStorage.getItem(localStorage.key(i)))); } catch {} }
      return out;
    })()`);
  }
  async problems(): Promise<string[]> {
    return this.page.locator('.create-problems li').allTextContents();
  }
  sheet = (): Locator => this.page.locator('.page-form__sheet');
  /** The sheet as it reads: the text of each printed line, and the values of the controls in it, but none of an open card. */
  async sheetText(): Promise<string> {
    return this.page.evaluate(`(() => {
      const read = (el) => {
        if (el.nodeType === 3) return el.textContent;
        if (el.nodeType !== 1) return '';
        if (el.matches('.floating, dialog, .visually-hidden, script, style, .rte-tools, .rte__label')) return '';
        if (el.matches('input, textarea')) return el.value;
        if (el.matches('select')) return el.selectedOptions[0]?.textContent ?? '';
        const inner = [...el.childNodes].map(read).join('');
        return /^(P|LI|DIV|DD|DT|TD|TH|H[1-6]|SECTION|HEADER|CAPTION|BR)$/.test(el.tagName) ? inner + '\\n' : inner;
      };
      return read(document.querySelector('.page-form__sheet')).replace(/[ \\t]+/g, ' ').replace(/\\s*\\n\\s*/g, '\\n').trim();
    })()`);
  }

  /** The open card, or the whole page when none is open. */
  scope(): Locator {
    return this.page.locator('body');
  }
  card = (path: string): Locator => this.page.locator(cardOf(path));
  async openCard(path: string): Promise<Locator> {
    const card = this.card(path);
    if ((await card.count()) > 0) return card;
    await this.done();
    const line = this.page.locator(`[data-card-path="${path}"] > .page-line__trigger`).first();
    await line.focus();
    await this.page.keyboard.press('Enter');
    await card.waitFor();
    return card;
  }
  /** Closes the open card with Done. */
  async done(): Promise<void> {
    const done = this.page.locator('.page-editor-card__foot > button, .page-card-dialog button').filter({ hasText: /^Done$/ });
    if ((await done.count()) > 0) await done.first().click();
  }

  control = (label: string, within: Locator = this.scope()): Locator => within.getByLabel(label, { exact: true }).locator('visible=true').first();
  /** Fills a box, by typing over what it holds. */
  async fill(label: string, text: string, within?: Locator): Promise<void> {
    const box = this.control(label, within);
    await box.fill(text);
    await box.blur();
  }
  name = (text: string) => this.fill('Name', text, this.sheet());
  async select(label: string, option: string, within?: Locator): Promise<void> {
    const list = this.control(label, within);
    await list.selectOption({ label: option }).catch(() => list.selectOption(option));
  }
  /** Sets a scrubbed number by pressing it and typing. */
  async number(label: string, value: number | string, within?: Locator): Promise<void> {
    const at = this.control(label, within);
    await at.focus();
    await this.page.keyboard.press('Enter');
    await this.page.keyboard.press('Control+a');
    await this.page.keyboard.type(String(value));
    await this.page.keyboard.press('Enter');
  }
  /** Turns a chip on or off. */
  async chip(label: string, on = true, within: Locator = this.scope()): Promise<void> {
    const chip = within.getByRole('button', { name: label, exact: true }).locator('visible=true').first();
    if ((await chip.getAttribute('aria-pressed')) !== String(on)) await chip.click();
  }
  async press(label: string | RegExp, within: Locator = this.scope()): Promise<void> {
    await within.getByRole('button', { name: label, ...(typeof label === 'string' && { exact: true }) }).locator('visible=true').first().click();
    await this.settle();
  }
  /** An add takes the cursor to its new box a moment after the press; typing sooner than a person could loses the first key. */
  settle = () => this.page.waitForTimeout(120);
  /** Types a name into a combobox and takes the match with that name. */
  async pick(label: string, name: string, within?: Locator): Promise<void> {
    const box = this.control(label, within);
    await box.click();
    await box.fill(name);
    const option = this.page.locator('[role=option]:visible').filter({ hasText: name });
    await option.first().waitFor();
    const all = await option.all();
    for (const o of all) {
      const text = (await o.innerText()).split('\n')[0]!.trim();
      if (text.toLowerCase() === name.toLowerCase()) return o.click();
    }
    await option.first().click();
  }

  /** Fills the form a value from `/` opens, and inserts it. A damage roll goes in as the form starts, with a note. */
  async fillValue(body: string, notes: string[]): Promise<void> {
    const form = this.page.locator('.rte-menu--chip .slot-editor');
    const [kind, ability, adjust] = body.split(':');
    if (body.startsWith('dc=')) {
      await this.select('Ability', 'fixed', form);
      await this.number('DC', body.slice(3), form);
    } else if (kind === 'dmg') {
      notes.push(`the damage form isn't filled: {${body}}`);
    } else {
      await this.select('Ability', ability!, form);
      if (adjust) {
        const total = this.control(kind === 'dc' ? 'DC' : 'Bonus', form);
        const now = Number((await total.textContent())!.replace('−', '-').replace(/[^\d-]/g, ''));
        await this.number(kind === 'dc' ? 'DC' : 'Bonus', now + Number(adjust), form);
      }
    }
    // A number's Enter may already have put the value in.
    if (await form.count()) await form.locator('.slot-editor__foot button').click();
  }

  editor = (label: string, within: Locator = this.scope()): Locator => within.locator(`.rte__content[aria-label="${label}"]`).locator('visible=true').first();
  /** The menu or panel the editor shows now. */
  menu = (): Locator => this.page.locator('.rte-menu:visible');

  /**
   * Writes stored text into a prose field with the keyboard and its menus, as an author would: plain text typed, a link from `@`, a
   * creature's value from `/` and its box, bold and italic from the shortcuts, lists and tables from their Markdown or `/`.
   * Returns what it had to work around, one note each.
   */
  async write(label: string, text: string, names: ReadonlyMap<string, string>, within?: Locator): Promise<string[]> {
    const notes: string[] = [];
    const field = this.editor(label, within);
    await field.click();
    await this.page.keyboard.press('Control+a');
    await this.page.keyboard.press('Backspace');
    const keys = this.page.keyboard;
    /** Puts in a link or a value from its menu, and says what stood in the way. */
    const atom = async (part: string, source: string) => {
      const link = part.startsWith('{ref:');
      const body = part.slice(1, -1);
      const [key, display] = link ? [body.slice(4).split(' ')[0]!, body.includes(' ') ? body.slice(body.indexOf(' ') + 1) : undefined] : [body, undefined];
      const item = body.startsWith('atk') ? 'Attack bonus' : body.startsWith('dc') ? 'Save DC' : body.startsWith('dmg') ? 'Damage roll' : body.startsWith('mod') ? 'Ability modifier' : 'Proficiency bonus';
      const trigger = link ? '@' : '/';
      // The menu opens after a space, a chip, or a line's start; elsewhere the author makes room and takes it out again.
      await keys.type(trigger);
      const made = !(await this.menu().isVisible().catch(() => false));
      if (made) {
        await keys.press('Backspace');
        await keys.type(` ${trigger}`);
        notes.push(`no ${trigger} menu after ${JSON.stringify(source.slice(Math.max(0, source.indexOf(part) - 2), source.indexOf(part)))}`);
      }
      if (display) notes.push(`a link can't be given its own words: ${part}`);
      const name = link ? (names.get(key) ?? key) : item;
      await keys.insertText(name.slice(0, 40));
      let taken = false;
      for (const option of await this.menu().locator('[role=option]').all()) {
        const words = await option.locator('span').allInnerTexts();
        if (words[0] !== name || (link && words[1] && words[1].toLowerCase().replace(/ /g, '-') !== key.split('/')[0])) continue;
        await option.click();
        taken = true;
        break;
      }
      if (!taken) {
        notes.push(`the ${trigger} menu doesn't offer ${part}`);
        await keys.press('Escape');
      } else if (!link && body !== 'pb') {
        await this.fillValue(body, notes);
        await keys.press('End');
      }
      if (made && taken) {
        await keys.press('ArrowLeft');
        await keys.press('Backspace');
        await keys.press('ArrowRight');
      }
    };
    /** Types words: the first and last few key by key, since Markdown's shortcuts and the menus read them, the rest at once. */
    const words = async (part: string) => {
      if (part.length < 16) return keys.type(part);
      await keys.type(part.slice(0, 4));
      await keys.insertText(part.slice(4, -4));
      await keys.type(part.slice(-4));
    };
    const inline = async (source: string) => {
      const parts = source.split(/(\*{1,3}|\{[^{}]*\}|\\\n|\n)/).filter((p) => p !== '');
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]!;
        if (/^\*+$/.test(part)) {
          const toggle = async () => {
            if (part.length !== 2) await keys.press('Control+i');
            if (part.length !== 1) await keys.press('Control+b');
          };
          await toggle();
        } else if (part === '\\\n' || part === '\n') await keys.press('Shift+Enter');
        else if (part.startsWith('{')) await atom(part, source);
        else await words(part);
      }
    };
    const blocks = text.split('\n\n');
    for (const [i, block] of blocks.entries()) {
      if (i > 0) {
        await keys.press('Enter');
        // A blank item ends the list before it.
        if (/^(?:- |\d+\. )/.test(blocks[i - 1]!.split('\n').at(-1)!)) await keys.press('Enter');
      }
      if (block.startsWith('| ')) {
        await this.table(field, block, inline);
        continue;
      }
      for (const [j, row] of (/^(?:- |\d+\. )/m.test(block) ? block.split('\n') : [block]).entries()) {
        const marker = /^(- |\d+\. )/.exec(row)?.[0];
        if (j > 0) await keys.press('Enter');
        if (marker && (j === 0 || !/^(- |\d+\. )/.test(block.split('\n')[j - 1]!))) await keys.type(marker);
        await inline(marker ? row.slice(marker.length) : row);
      }
    }
    return notes;
  }
  /** A table from `/table`, grown to size, each cell reached with Tab. */
  private async table(field: Locator, block: string, inline: (text: string) => Promise<void>): Promise<void> {
    const keys = this.page.keyboard;
    const rows = block.split('\n').filter((_, i) => i !== 1).map((row) => row.replace(/^\| ?| ?\|$/g, '').split(/ ?(?<!\\)\| ?/));
    await keys.type('/table');
    await keys.press('Enter');
    const tools = this.page.getByRole('toolbar', { name: 'Table' });
    for (let c = 2; c < rows[0]!.length; c++) await tools.getByRole('button', { name: 'Column right' }).click();
    for (let r = 3; r < rows.length; r++) await tools.getByRole('button', { name: 'Row below' }).click();
    const cells = field.locator('table').last().locator('th, td');
    for (const [i, cell] of rows.flat().entries()) {
      const at = cells.nth(i);
      await at.click();
      await keys.press('Home');
      await keys.press('Shift+End');
      if ((await at.innerText()).trim() !== '') await keys.press('Backspace');
      await inline(cell.replace(/\\\|/g, '|'));
    }
  }
}

/** The names `@` searches by, for each `<type>/<id>` a text links. */
export function refNames(dataDir = join(ROOT, 'site/dist')): Map<string, string> {
  const names = new Map<string, string>();
  const find = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(find);
    else if (value && typeof value === 'object') {
      const v = value as Record<string, unknown>;
      if (typeof v.name === 'string') {
        if (typeof v.key === 'string') names.set(v.key, v.name);
        else if (typeof v.type === 'string' && typeof v.id === 'string') names.set(`${v.type}/${v.id}`, v.name);
      }
      Object.values(v).forEach(find);
    }
  };
  for (const file of ['library.json', 'data/dnd-5e-2024/lookups.json']) {
    find(JSON.parse(readFileSync(join(dataDir, file), 'utf8')));
  }
  for (const type of ['class-feature', 'class-option', 'species-trait']) {
    for (const file of readdirSync(join(ROOT, 'content/dnd-5e-2024', type))) {
      const id = file.replace(/\.json$/, '');
      names.set(`${type}/${id}`, entryFile(type, id).name);
    }
  }
  return names;
}
