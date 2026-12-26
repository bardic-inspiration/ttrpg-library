// Lens E's counting walker (issue #925): works a create page one interaction at a time, as a person would, and records what each one
// cost. `tasks.ts` and `keyboard.ts` use it.
//   interaction   a press, a choice from a list, a run of typing, or one key that acts (Enter, Escape, an arrow)
//   off screen    the control an interaction needed wasn't in view, so the person had to scroll to find it
//   cursor        after adding a part, focus wasn't in a text box, so what's typed next goes nowhere
//   detour        interactions the script takes because a first-time author would try them; each names its reason. The choice of
//                 detours is the evaluator's judgment. The counts aren't.
import type { Locator } from 'playwright';
import { RAW_SYNTAX, type Form } from './driver.ts';

export interface Note { note: string; finding?: string; interactions?: number }
export interface WalkResult {
  interactions: number;
  detours: Note[];
  offScreen: string[];
  cursorLost: string[];
  /** Code the page showed that nobody typed, each once, with the step it came after. */
  rawSyntax: { seen: string; after: string }[];
}

export class Walk {
  readonly result: WalkResult = { interactions: 0, detours: [], offScreen: [], cursorLost: [], rawSyntax: [] };
  private last = 'open';
  constructor(readonly form: Form) {}
  get page() { return this.form.page; }
  get keys() { return this.form.page.keyboard; }
  sheet = (): Locator => this.form.sheet();
  /** The open card. */
  card = (): Locator => this.page.locator('[data-card-body]:visible').first();
  button = (name: string | RegExp, within: Locator = this.page.locator('body')): Locator =>
    within.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) }).locator('visible=true').first();
  labeled = (label: string, within: Locator = this.page.locator('body')): Locator =>
    within.locator(`input[aria-label="${label}"], select[aria-label="${label}"], textarea[aria-label="${label}"], [role=spinbutton][aria-label="${label}"]`).locator('visible=true').first();

  private async count(step: string): Promise<void> {
    this.result.interactions += 1;
    this.last = step;
    await this.page.waitForTimeout(60);
    await this.look();
  }
  /** Reads every visible word and box for code. */
  async look(): Promise<void> {
    const seen = await this.page.evaluate(`(() => {
      const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
      const words = [];
      const walker = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.parentElement && !n.parentElement.closest('script, style, .create-json, .visually-hidden') && shown(n.parentElement)) words.push(n.textContent);
      for (const el of document.querySelectorAll('.floating *, dialog[open] *')) for (const n of el.childNodes) if (n.nodeType === 3 && shown(el)) words.push(n.textContent);
      for (const el of document.querySelectorAll('input, textarea')) if (shown(el)) words.push(el.value);
      return [...new Set(words.map((w) => w.trim()).filter(Boolean))];
    })()`) as string[];
    for (const text of seen) {
      const raw = RAW_SYNTAX.test(text) || /^(?:dmg|dc|atk|mod|ref):/.test(text);
      if (raw && !this.result.rawSyntax.some((r) => r.seen === text.slice(0, 120))) this.result.rawSyntax.push({ seen: text.slice(0, 120), after: this.last });
    }
  }
  private async inView(at: Locator, step: string): Promise<void> {
    await at.waitFor();
    const hidden = await at.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true;
      const top = document.elementFromPoint(x, y);
      return !top || !(el.contains(top) || top.contains(el) || top.closest('label')?.contains(el));
    });
    if (hidden) this.result.offScreen.push(step);
  }
  async tap(at: Locator, step: string): Promise<void> {
    await this.inView(at, step);
    await at.click();
    await this.count(step);
  }
  async type(text: string): Promise<void> {
    await this.keys.type(text);
    await this.count(`type “${text.slice(0, 40)}”`);
  }
  async key(key: string): Promise<void> {
    await this.keys.press(key);
    await this.count(key);
  }
  /** A choice from a browser list: opening it and taking the option, as one press each. */
  async choose(at: Locator, label: string, step: string): Promise<void> {
    await this.inView(at, step);
    await at.selectOption({ label });
    this.result.interactions += 1;
    await this.count(`${step}: ${label}`);
  }
  /** Types over what a box holds, pressing it first unless the cursor is already there. */
  async fill(at: Locator, text: string, step: string): Promise<void> {
    await at.waitFor();
    if (!(await at.evaluate((el) => el === document.activeElement))) await this.tap(at, step);
    else if (!(await at.evaluate((el) => el.getAttribute('role') === 'spinbutton'))) await at.selectText();
    await this.type(text);
  }
  async number(at: Locator, value: number, step: string): Promise<void> {
    await this.fill(at, String(value), step);
    await this.keys.press('Tab');
  }
  /** Finds a library entry in a search box, and takes the first match with that name. */
  async find(at: Locator, words: string, name: string, step: string): Promise<void> {
    await this.fill(at, words, step);
    const option = this.page.locator('[role=option]:visible').filter({ hasText: name }).first();
    await option.waitFor();
    await this.tap(option, `take ${name}`);
  }
  /** Adds a part, then notes whether its first box took the cursor. */
  async add(at: Locator, step: string): Promise<void> {
    await this.tap(at, step);
    await this.page.waitForTimeout(150);
    const typing = await this.page.evaluate(() => {
      const el = document.activeElement;
      return !!el && (el.matches('input, textarea, select, [role=spinbutton]') || (el as HTMLElement).isContentEditable);
    });
    if (!typing) this.result.cursorLost.push(step);
  }
  editor = (label: string): Locator => this.page.locator(`.rte__content[aria-label="${label}"]`).locator('visible=true').first();
  menuItem = (name: string): Locator => this.page.locator('.rte-menu:visible [role=option]').filter({ has: this.page.locator(`span:text-is("${name}")`) }).first();
  /** Types `/words` or `@words` and takes the item with that name. */
  async insert(words: string, name: string): Promise<void> {
    await this.type(words);
    await this.tap(this.menuItem(name), `${words.trim()} → ${name}`);
  }
  async done(): Promise<void> {
    await this.tap(this.button('Done'), 'Done');
  }
  async detour(note: string, finding: string | undefined, work: () => Promise<void>): Promise<void> {
    const before = this.result.interactions;
    await work();
    this.result.detours.push({ note, ...(finding && { finding }), interactions: this.result.interactions - before });
  }
  /** The entry's own fields, last, as a first visit finds them out: from the problems at the top. */
  async finish(summary: string, author = 'Newcomer'): Promise<void> {
    const problem = this.page.locator('.create-header').getByText('Summary', { exact: true });
    await this.tap(problem, 'problem link: Summary');
    await this.type(summary);
    if ((await this.page.locator('.create-header').getByText('Author', { exact: true }).count()) > 0) {
      await this.tap(this.page.locator('.create-header').getByText('Author', { exact: true }), 'problem link: Author');
      await this.type(author);
    }
    await this.keys.press('Tab');
    await this.page.waitForTimeout(300);
    await this.look();
  }
}
