// Lens C's behavior table (issue #925), not an npm script: `npx tsx scripts/evaluate-create/behaviour.ts` serves the built site
// (`npm run build` first) and gives every number control, and every menu, picker, and card of the create forms, the same keys and
// presses: Enter, Escape, Tab, the arrows, a drag, and a press outside. It writes what each did to OUT
// (default `snapshots/evaluate/behaviour.json`), with a capture of each surface open. Nothing here judges; the round reads the table.
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import type { Locator, Page } from 'playwright';
import { launchChromium } from '../browser/index.ts';
import { serveSite } from '../serve/index.ts';
import { cardOf, caseUrl, type CreateCase } from './cases.ts';

const ROOT = process.cwd();
const OUT = process.env.OUT ?? join(ROOT, 'snapshots/evaluate/behaviour.json');
const SHOTS = join(dirname(OUT), 'captures');
mkdirSync(SHOTS, { recursive: true });

const server = await serveSite(join(ROOT, 'site/dist'));
const browser = await launchChromium();
const errors: string[] = [];

async function openPage(c: CreateCase, width = 1440): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(4000);
  page.on('pageerror', (e) => errors.push(`${c.type}/${c.id ?? 'blank'}: ${e.message}`));
  await page.goto(caseUrl(server.url, c), { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.page-form');
  await settle(page);
  return page;
}
const settle = (page: Page) => page.waitForTimeout(120);

/** Every try gets a page of its own, so they run side by side, as many at once as there are processors. */
const LANES = Math.max(2, availableParallelism());
let running = 0;
const waiting: (() => void)[] = [];
async function lane<T>(job: () => Promise<T>): Promise<T> {
  if (running >= LANES) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await job();
  } finally {
    running--;
    waiting.shift()?.();
  }
}
/** The tries' results in the order given, whichever finished first. */
const inOrder = async (tries: [string, Promise<Record<string, string>>][]): Promise<Record<string, string>> => Object.assign({}, ...(await Promise.all(tries.map(([, result]) => result)))) as Record<string, string>;

/** What holds focus, named as a reader of the table would name it. */
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return 'the page';
    if (el.closest('.rte__content')) return 'the text';
    if (el.classList.contains('page-line__trigger')) return 'the line';
    if (el.classList.contains('page-editor-card')) return 'the card';
    return el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? el.tagName.toLowerCase();
  });

async function openCard(page: Page, path: string): Promise<void> {
  // The line's button lies under its text, so a pointer press lands on the text: the keyboard opens it on every kind of line.
  const line = page.locator(`.page-form [data-card-path="${path}"] .page-line__trigger`).first();
  await line.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector(cardOf(path));
  await settle(page);
}

// --- Numbers -----------------------------------------------------------------------------------------------------------------------

interface NumberCase {
  control: string;
  file: string;
  at: CreateCase;
  /** Gets to the control. */
  reach: (page: Page) => Promise<void>;
  /** The control, whichever element it is at the moment. */
  find: (page: Page) => Locator;
}

const byLabel = (label: string) => (page: Page) => page.locator(`[aria-label="${label}"]:is(input, [role=spinbutton])`).first();

/** Opens a slot form from `/` in the text of a card. */
const slash = (card: string | undefined, item: string, field = 0) => async (page: Page): Promise<void> => {
  if (card) await openCard(page, card);
  const text = page.locator(`${card ? cardOf(card) : '.page-form__sheet'} .rte__content`).nth(field);
  await text.scrollIntoViewIfNeeded();
  await text.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' /');
  await page.waitForSelector('.rte-menu');
  await page.keyboard.type(item);
  await settle(page);
  await page.keyboard.press('Enter');
  await settle(page);
};

const NUMBERS: NumberCase[] = [
  { control: 'Scrub', file: 'components/create/page/Scrub.tsx', at: { type: 'creature', id: 'troll' }, reach: async () => undefined, find: byLabel('Hit dice') },
  { control: 'DiceField count', file: 'components/create/page/DiceField.tsx', at: { type: 'item', id: 'wand-of-fireballs' }, reach: (page) => openCard(page, 'charges'), find: (page) => page.locator('.page-dice__box').first() },
  { control: 'Slot form number', file: 'components/create/SlotEditor.tsx', at: { type: 'spell', id: 'fire-bolt' }, reach: slash(undefined, 'area'), find: (page) => page.locator('.slot-editor .page-scrub').first() },
  {
    control: 'NumberField',
    file: 'components/shared/NumberField.tsx',
    at: { type: 'spell', id: 'summon-dragon' },
    reach: (page) => openCard(page, 'statBlocks.0'),
    find: (page) => page.locator('.page-editor-card .number-field input').first(),
  },
];

const valueOf = (control: Locator): Promise<string> => control.evaluate((el) => (el instanceof HTMLInputElement ? el.value : (el.textContent ?? '')).trim());

async function numberFacts(c: NumberCase): Promise<Record<string, string>> {
  const tries: [string, Promise<Record<string, string>>][] = [];
  /** Runs one try on a fresh page and says what the value went from and to. */
  const attempt = (name: string, act: (page: Page, control: Locator) => Promise<void>) => tries.push([name, lane(async () => {
    const facts: Record<string, string> = {};
    const page = await openPage(c.at);
    try {
      await c.reach(page);
      const control = c.find(page);
      await control.scrollIntoViewIfNeeded();
      const before = await valueOf(control);
      await act(page, control);
      await settle(page);
      const left = (await c.find(page).count()) > 0;
      facts[name] = left ? `${before} → ${await valueOf(c.find(page))}` : `${before} → the control closed`;
      facts[`${name}: focus`] = await focused(page);
    } catch (error) {
      facts[name] = `failed: ${(error as Error).message.split('\n')[0]}`;
    }
    await page.close();
    return facts;
  })]);
  attempt('ArrowUp on focus', async (page, control) => (await control.focus(), page.keyboard.press('ArrowUp')));
  attempt('Shift+ArrowUp on focus', async (page, control) => (await control.focus(), page.keyboard.press('Shift+ArrowUp')));
  attempt('Click, then ArrowUp', async (page, control) => (await control.click(), await settle(page), page.keyboard.press('ArrowUp')));
  attempt('Type 7, Enter', async (page, control) => (await control.click(), await settle(page), await page.keyboard.press('Control+a'), await page.keyboard.type('7'), page.keyboard.press('Enter')));
  attempt('Type 7, Escape', async (page, control) => (await control.click(), await settle(page), await page.keyboard.press('Control+a'), await page.keyboard.type('7'), page.keyboard.press('Escape')));
  attempt('Empty it, Tab', async (page, control) => (await control.click(), await settle(page), await page.keyboard.press('Control+a'), await page.keyboard.press('Delete'), page.keyboard.press('Tab')));
  attempt('Type 99999, Tab', async (page, control) => (await control.click(), await settle(page), await page.keyboard.press('Control+a'), await page.keyboard.type('99999'), page.keyboard.press('Tab')));
  attempt('Drag up 60px', async (page, control) => {
    const box = (await control.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - i * 5);
    await page.mouse.up();
  });
  return inOrder(tries);
}

// --- Surfaces ----------------------------------------------------------------------------------------------------------------------

interface SurfaceCase {
  surface: string;
  file: string;
  at: CreateCase;
  open: (page: Page) => Promise<void>;
  /** The panel that is the surface. */
  panel: string;
  /** The card around it, when it opens inside one. */
  card?: string;
}

const type = (page: Page, text: string) => page.keyboard.type(text);
const caretIn = (card: string | undefined, keys: string) => async (page: Page) => {
  if (card) await openCard(page, card);
  const text = page.locator(`${card ? cardOf(card) : '.page-form__sheet'} .rte__content`).first();
  await text.scrollIntoViewIfNeeded();
  await text.click();
  await page.keyboard.press('Control+End');
  await type(page, keys);
  await settle(page);
};

const TROLL: CreateCase = { type: 'creature', id: 'troll' };
const SURFACES: SurfaceCase[] = [
  { surface: 'Editor card', file: 'components/create/page/EditableLine.tsx', at: TROLL, open: (page) => openCard(page, 'traits.0'), panel: cardOf('traits.0') },
  { surface: 'Rules-text / menu', file: 'components/shared/RulesTextEditor.tsx', at: TROLL, open: caretIn('traits.0', ' /'), panel: '.rte-menu', card: 'traits.0' },
  { surface: 'Rules-text @ menu', file: 'components/shared/RulesTextEditor.tsx', at: TROLL, open: caretIn('traits.0', ' @pro'), panel: '.rte-menu', card: 'traits.0' },
  {
    surface: 'Slot form (damage)',
    file: 'components/create/SlotEditor.tsx',
    at: { type: 'species', id: 'dragonborn' },
    open: slash('traits.1', 'dice and type'),
    panel: '.slot-editor',
    card: 'traits.1',
  },
  { surface: 'Slot list (ability)', file: 'components/shared/Combobox.tsx (PickList)', at: TROLL, open: slash('traits.0', 'save or check'), panel: '.rte-menu--chip', card: 'traits.0' },
  {
    surface: 'Token value box',
    file: 'components/shared/RulesTextEditor.tsx',
    at: TROLL,
    open: async (page) => {
      await slash('traits.0', 'damage roll')(page);
      await page.locator(`${cardOf('traits.0')} .rte-chip[data-kind=token] .rte-chip__words`).last().click();
      await settle(page);
    },
    panel: '.rte-menu--chip .slot-editor',
    card: 'traits.0',
  },
  {
    surface: 'Link picker',
    file: 'components/shared/Combobox.tsx (PickList)',
    at: { type: 'spell', id: 'fog-cloud' },
    open: async (page) => {
      // The chips are drawn again as the library's names arrive.
      await page.waitForLoadState('networkidle');
      const chip = page.locator('.page-form__sheet .rte-chip[data-kind=ref] .rte-chip__words').first();
      await chip.scrollIntoViewIfNeeded();
      await chip.click();
      await settle(page);
      await type(page, 'prone');
      await settle(page);
    },
    panel: '.rte-menu--chip',
  },
  {
    surface: 'Combobox (a ref)',
    file: 'components/create/page/RefPick.tsx',
    at: { type: 'background', id: 'criminal' },
    open: async (page) => {
      await openCard(page, 'tool');
      await page.locator('.combobox__box').first().click();
      await settle(page);
    },
    panel: '.combobox__list',
    card: 'tool',
  },
  {
    surface: 'Suggested words',
    file: 'components/create/page/SuggestText.tsx',
    at: { type: 'feat', id: 'grappler' },
    open: async (page) => {
      await openCard(page, 'prerequisites');
      await page.locator('[aria-label="Prerequisite text"]').click();
      await settle(page);
    },
    panel: '.combobox__list',
    card: 'prerequisites',
  },
  {
    surface: 'From Library search',
    file: 'components/create/page/RefSearch.tsx',
    at: { type: 'creature', id: 'mage' },
    open: async (page) => {
      await openCard(page, 'spellcasting');
      await page.locator('.ref-search input').click();
      await type(page, 'fire');
      await settle(page);
    },
    panel: '.ref-search__list',
    card: 'spellcasting',
  },
  {
    surface: 'Die menu',
    file: 'components/create/page/DiePick.tsx',
    at: { type: 'item', id: 'wand-of-fireballs' },
    open: async (page) => {
      await openCard(page, 'charges');
      await page.locator('.page-die-pick__trigger').first().click();
      await settle(page);
    },
    panel: '.page-die-pick__panel',
    card: 'charges',
  },
  {
    surface: 'Selection bar',
    file: 'components/shared/RulesTextEditor.tsx',
    at: TROLL,
    open: async (page) => {
      await caretIn('traits.0', '')(page);
      await page.keyboard.press('Shift+Home');
      await settle(page);
    },
    panel: '.rte-menu--bar',
    card: 'traits.0',
  },
  {
    surface: 'Suggestion popover',
    file: 'components/create/Suggest.tsx',
    at: { type: 'creature' },
    open: async (page) => {
      const chip = page.locator('.suggest__item button, .suggest__item .chip').first();
      await chip.scrollIntoViewIfNeeded();
      await chip.click();
      await settle(page);
    },
    panel: '.suggest__item .floating',
  },
];

/** The text and box values around a surface, without the open lists' own words. */
const words = (page: Page, c: SurfaceCase): Promise<string> =>
  page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return '';
    const copy = root.cloneNode(true) as Element;
    for (const list of copy.querySelectorAll('.floating:not([data-card-body]), .page-form__sheet [data-card-body], .rte-menu, .rte__slots, .rte-tools')) list.remove();
    return `${copy.textContent}|${[...root.querySelectorAll('input:not(.floating input), select:not(.floating select)')].map((el) => (el as HTMLInputElement).value).join('|')}`;
  }, c.card ? cardOf(c.card) : '.page-form__sheet');

/** The option Enter would take. */
const active = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector('[role=option][data-active], .ref-search__list [role=option][aria-selected=true], .menu__item:focus')?.textContent ?? '');

async function surfaceFacts(c: SurfaceCase): Promise<Record<string, string>> {
  const tries: [string, Promise<Record<string, string>>][] = [];
  const shown = async (page: Page, selector: string) => (await page.locator(selector).count()) > 0 && (await page.locator(selector).first().isVisible());
  const attempt = (name: string, act: (page: Page) => Promise<void>) => tries.push([name, lane(async () => {
    const facts: Record<string, string> = {};
    const page = await openPage(c.at);
    try {
      await c.open(page);
      if (!(await shown(page, c.panel))) throw new Error('the surface did not open');
      if (name === 'Opens') await page.screenshot({ path: join(SHOTS, `c1-${c.surface.replace(/\W+/g, '-').toLowerCase()}.png`) });
      const before = await words(page, c);
      const activeBefore = await active(page);
      await act(page);
      await settle(page);
      const open = await shown(page, c.panel);
      const card = c.card === undefined ? '' : (await shown(page, cardOf(c.card))) ? ', card stays' : ', card closes too';
      const after = await words(page, c);
      const activeAfter = await active(page);
      const moved = open && activeAfter !== activeBefore ? `, highlight ${activeBefore.slice(0, 22) || 'none'} → ${activeAfter.slice(0, 22) || 'none'}` : '';
      facts[name] = `${open ? 'stays open' : 'closes'}${card}${card.includes('closes') || after === before ? '' : ', the value changed'}${moved}; focus on ${await focused(page)}`;
    } catch (error) {
      facts[name] = `failed: ${(error as Error).message.split('\n')[0]}`;
    }
    await page.close();
    return facts;
  })]);
  attempt('Opens', async () => undefined);
  attempt('Escape', (page) => page.keyboard.press('Escape'));
  attempt('Tab', (page) => page.keyboard.press('Tab'));
  attempt('ArrowDown', (page) => page.keyboard.press('ArrowDown'));
  attempt('End', (page) => page.keyboard.press('End'));
  attempt('Enter', (page) => page.keyboard.press('Enter'));
  // The card's own empty foot when there's a card, else the page's hero: outside the surface either way.
  attempt('Press outside, in the card', async (page) => {
    if (c.card === undefined) return;
    await page.locator('.page-editor-card__foot').first().click({ position: { x: 4, y: 4 } });
  });
  attempt('Press outside, on the page', (page) => page.locator('.page-hero').first().click({ position: { x: 6, y: 6 } }));
  return inOrder(tries);
}

// --- Probes: single claims of the round --------------------------------------------------------------------------------------------

const textOf = (locator: Locator) => locator.evaluate((el) => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : (el.textContent ?? '')).trim());
const PROBES: Record<string, { at: CreateCase; run: (page: Page) => Promise<unknown> }> = {
  'A creature damage chip: its words, its tooltip, and what a click opens': {
    at: TROLL,
    run: async (page) => {
      await slash('traits.0', 'damage roll')(page);
      const chip = page.locator(`${cardOf('traits.0')} .rte-chip[data-kind=token] .rte-chip__words`).last();
      const tooltip = await chip.getAttribute('title');
      const reads = await textOf(chip);
      await chip.click();
      await settle(page);
      return { reads, tooltip, opens: await textOf(page.locator('.rte-menu--chip .slot-editor__words')), pickerOnInsert: 'none' };
    },
  },
  'A spell damage slot, once filled': {
    at: { type: 'spell', id: 'fire-bolt' },
    run: async (page) => {
      await slash(undefined, 'dice and type')(page);
      const fields = await page.locator('.slot-editor .page-field__label').allTextContents();
      await page.keyboard.press('Enter');
      await settle(page);
      const text = await textOf(page.locator('.page-form__sheet .rte__content').first());
      return { fields, text: text.slice(-40), chipsLeft: await page.locator('.page-form__sheet .rte__content').first().locator('.rte-chip:not([data-kind=ref])').count() };
    },
  },
  'A condition: added from a list of conditions, reopened in a library search': {
    at: { type: 'species', id: 'dragonborn' },
    run: async (page) => {
      await slash('traits.1', 'linked')(page);
      const added = await page.locator('.rte-menu--chip [role=option]').count();
      await page.keyboard.press('Enter');
      await settle(page);
      await page.locator(`${cardOf('traits.1')} .rte-chip[data-kind=ref] .rte-chip__words`).last().click();
      await settle(page);
      return { offeredOnAdd: added, offeredOnEdit: await page.locator('.rte-menu--chip [role=option]').count(), says: await textOf(page.locator('.rte-menu--chip').first()) };
    },
  },
  'Raw link syntax: a reaction spell trigger': { at: { type: 'spell', id: 'divine-smite' }, run: async (page) => textOf(page.locator('[aria-label="Trigger"]')) },
  'Raw link syntax: a starting equipment line': {
    at: { type: 'background', id: 'criminal' },
    run: async (page) => {
      await openCard(page, 'equipment.0');
      return page.locator(`${cardOf('equipment.0')} input[aria-label$="text"]`).evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).value));
    },
  },
  'Emptying an optional text: whether its box stays': {
    at: { type: 'creature', id: 'mage' },
    run: async (page) => {
      const out: Record<string, unknown> = {};
      await openCard(page, 'spellcasting');
      await page.getByRole('button', { name: '+ Note', exact: true }).click();
      await settle(page);
      const note = page.locator(`${cardOf('spellcasting')} .rte__content`);
      await note.click();
      await page.keyboard.type('a');
      await settle(page);
      await page.keyboard.press('Backspace');
      await settle(page);
      out['creature spellcasting note, emptied'] = (await note.count()) ? 'stays' : 'the box goes';
      return out;
    },
  },
  'Emptying an optional text: a creature action read from the library': {
    at: { type: 'creature', id: 'aboleth' },
    run: async (page) => {
      const cards = await page.locator('[data-card-path^="actions."]').count();
      for (let i = 0; i < cards; i++) {
        await openCard(page, `actions.${i}`);
        const box = page.locator(`[data-control-path="actions.${i}.onHit"] .rte__content`);
        if (await box.count()) {
          await box.click();
          await page.keyboard.press('Control+a');
          await page.keyboard.press('Backspace');
          await settle(page);
          return { onHit: (await box.count()) ? 'stays' : 'the box goes', focus: await focused(page) };
        }
        await page.keyboard.press('Escape');
      }
      return 'no action with On a hit';
    },
  },
  'Emptying an optional text: a tool\'s Craft': {
    at: { type: 'equipment', id: 'chandlers-tools' },
    run: async (page) => {
      const box = page.locator('[data-control-path="tool.craft"] .rte__content');
      await box.click();
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Backspace');
      await settle(page);
      return (await box.count()) ? 'stays' : 'the box goes';
    },
  },
  'Emptying an optional text: a feat\'s Repeatable': {
    at: { type: 'feat' },
    run: async (page) => {
      await page.getByRole('button', { name: '+ Repeatable', exact: true }).click();
      await settle(page);
      const box = page.locator('[data-control-path="repeatable"] .rte__content');
      await box.click();
      await page.keyboard.type('a');
      await page.keyboard.press('Backspace');
      await settle(page);
      return (await box.count()) ? 'stays' : 'the box goes';
    },
  },
  'Tab out of a long list': {
    at: { type: 'background', id: 'criminal' },
    run: async (page) => {
      await openCard(page, 'tool');
      await page.locator('.combobox__box').first().click();
      await settle(page);
      await page.keyboard.press('Tab');
      await settle(page);
      const first = await focused(page);
      await page.keyboard.press('Tab');
      await settle(page);
      return { firstTab: first, secondTab: await focused(page) };
    },
  },
  'A die menu, opened from the keyboard': {
    at: { type: 'item', id: 'wand-of-fireballs' },
    run: async (page) => {
      await openCard(page, 'charges');
      await page.locator('.page-die-pick__trigger').first().focus();
      await page.keyboard.press('Enter');
      await settle(page);
      await page.keyboard.press('ArrowDown');
      await settle(page);
      return page.evaluate(() => (document.activeElement?.classList.contains('menu__item') ? 'the arrow reaches an item' : 'the arrow reaches nothing'));
    },
  },
  'The / menu, per field': {
    at: { type: 'class', id: 'warlock' },
    run: async (page) => {
      const list = async (locator: Locator) => {
        await locator.scrollIntoViewIfNeeded();
        await locator.click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type(' /');
        await page.waitForSelector('.rte-menu');
        const found = await page.locator('.rte-menu .option-list__item span:first-child').allTextContents();
        await page.keyboard.press('Escape');
        await page.keyboard.press('Backspace');
        return found;
      };
      return { 'Multiclassing': await list(page.locator('[data-control-path="multiclass"] .rte__content')), 'Option list intro': await list(page.locator('[data-control-path="optionLists.0.text"] .rte__content')) };
    },
  },
  'The / menu in a creature trait': {
    at: TROLL,
    run: async (page) => {
      await caretIn('traits.0', ' /')(page);
      return page.locator('.rte-menu .option-list__item').allTextContents();
    },
  },
  'Undo inside a text, then on the page': {
    at: { type: 'spell', id: 'fire-bolt' },
    run: async (page) => {
      const text = page.locator('.page-form__sheet .rte__content').first();
      const before = await textOf(text);
      await text.click();
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' Extra');
      await settle(page);
      await page.keyboard.press('Control+z');
      await settle(page);
      const inText = (await textOf(text)) === before;
      const box = page.locator('[aria-label="Name"]').first();
      const name = await textOf(box);
      await box.click();
      await page.keyboard.type('x');
      await settle(page);
      await page.keyboard.press('Control+z');
      await settle(page);
      return { undoInText: inText ? 'restores the text' : 'does not', undoInNameBox: (await textOf(box)) === name ? 'restores the name' : 'does not' };
    },
  },
};

const only = process.env.ONLY;
const picked = <T,>(list: readonly T[], name: (c: T) => string) => list.filter((c) => !only || name(c).includes(only));
const [numbers, surfaces, probes] = await Promise.all([
  Promise.all(picked(NUMBERS, (c) => c.control).map(async (c) => [c.control, { file: c.file, ...(await numberFacts(c)) }] as const)).then(Object.fromEntries),
  Promise.all(picked(SURFACES, (c) => c.surface).map(async (c) => [c.surface, { file: c.file, ...(await surfaceFacts(c)) }] as const)).then(Object.fromEntries),
  Promise.all(
    picked(Object.entries(PROBES), ([name]) => name).map(([name, probe]) =>
      lane(async () => {
        const page = await openPage(probe.at);
        const found = await probe.run(page).catch((error: Error) => `failed: ${error.message.split('\n')[0]}`);
        await page.close();
        return [name, found] as const;
      }),
    ),
  ).then(Object.fromEntries),
]);
await browser.close();
await server.close();
writeFileSync(OUT, `${JSON.stringify({ numbers, surfaces, probes, errors }, null, 2)}\n`);
console.log(JSON.stringify({ numbers, surfaces, probes, errors }, null, 1));
