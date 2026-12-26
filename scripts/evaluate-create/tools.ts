// Lens A's cases for the create page's tools on an unfinished draft (issue #925): Rescale, Start from, Fork, Compare, Nearest's Take, Parts,
// Drafts, autosave, and leaving the page; and text pasted from a web page, a PDF, and a word processor.
//   npx tsx scripts/evaluate-create/tools.ts           (`npm run build` first)
// ONLY (names), WORKERS (4), OUT (`snapshots/evaluate/tools.json`).
import { RAW_SYNTAX, type Form, type Lab } from './driver.ts';
import { reopen } from './probes.ts';
import { runProbes, type Probe } from './probe-run.ts';
import { differences } from './rebuild.ts';

const wait = (form: Form, ms = 250) => form.page.waitForTimeout(ms);
const more = async (form: Form, item: string) => {
  await form.done();
  await form.press('More');
  await form.page.getByRole('menuitem', { name: item, exact: true }).or(form.page.locator('.menu__item:visible').filter({ hasText: new RegExp(`^${item}$`) })).first().click();
  await wait(form);
};
const dialog = (form: Form, name: string) => form.page.getByRole('dialog', { name, exact: true });
const stats = async (form: Form) => (await form.entry()).stats as Record<string, any>;
const rawIn = (text: string): string[] => {
  const raw = RAW_SYNTAX.exec(text);
  return raw ? [`raw text: ${JSON.stringify(text.slice(Math.max(0, raw.index - 30), raw.index + 40))}`] : [];
};
const verdict = (bad: string[], fine: string) => ({ ok: bad.length === 0, saw: bad.length ? bad.join('; ') : fine });
const at = (lab: Lab, type: string, key?: string) => `${lab.url}dnd-5e-2024/create/${type}/${key ? `?draft=${encodeURIComponent(key)}` : ''}`;

/** A creature nobody has finished: a name, an unnamed action with half a phrase, and a trait with no text. */
async function unfinished(form: Form, name = 'Half Beast'): Promise<void> {
  if (name) await form.name(name);
  await form.press('+ Trait', form.sheet());
  await form.fill('Name', 'Odd Hide', await form.openCard('traits.0'));
  await form.done();
  if ((await form.page.locator('[data-card-path="actions.0"]').count()) === 0) await form.press('+ Action', form.sheet());
  const card = await form.openCard('actions.0');
  await form.control('Kind', card).selectOption('other');
  await card.locator('.rte__content').first().click();
  await form.page.keyboard.type('It roars. /save or condition');
  await wait(form);
  await form.page.keyboard.press('Enter');
  await form.page.keyboard.press('Escape');
  await form.done();
  await wait(form, 700);
}
const undoOnce = async (form: Form) => { await form.press('Undo'); await wait(form, 100); };

/** Presses paste with a clipboard of `html` and `text`. */
async function paste(form: Form, label: string, html: string, text: string): Promise<void> {
  const field = form.editor(label, form.sheet());
  await field.click();
  await field.evaluate((el, data) => {
    const transfer = new DataTransfer();
    if (data.html) transfer.setData('text/html', data.html);
    transfer.setData('text/plain', data.text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
  }, { html, text });
  await wait(form);
}
const pasted = (name: string, html: string, text: string, want: string): Probe => ({
  name: `paste ${name}`, type: 'spell', expect: `${want}; the same after saving and reopening`,
  run: async (form, lab) => {
    await paste(form, 'Effect', html, text);
    const field = form.editor('Effect', form.sheet());
    const look = async () => ({ text: (await field.innerText()).replace(/\s+/g, ' ').trim(), shape: await field.evaluate((el) => ['p', 'li', 'table', 'td, th', 'strong', 'em', 'br:not(.ProseMirror-trailingBreak)'].map((t) => `${t.split(':')[0]} ${el.querySelectorAll(t).length}`).join(', ')) });
    const before = await look();
    const stored = String((await stats(form)).effect);
    const problems = (await form.problems()).filter((p) => /ffect/.test(p));
    await form.name('Pasted Spell');
    await reopen(form, lab);
    const after = await look();
    const again = String((await stats(form)).effect);
    const bad = [
      ...(before.text !== after.text ? [`shows ${JSON.stringify(before.text)}, reopened ${JSON.stringify(after.text)}`] : []),
      ...(before.shape !== after.shape ? [`shape ${before.shape} → ${after.shape}`] : []),
      ...(stored !== again ? ['saving again changes it'] : []),
      ...problems.map((p) => `problem: ${p}`),
    ];
    return verdict(bad.concat(bad.length ? [`stored ${JSON.stringify(stored)}`] : []), `stored ${JSON.stringify(stored)}`);
  },
});

const TOOLS: Probe[] = [
  {
    name: 'Rescale an unfinished creature', type: 'creature', expect: 'the changes it lists, nothing raw, and one Undo takes it back',
    run: async (form) => {
      await unfinished(form);
      const before = await stats(form);
      await more(form, 'Rescale');
      const box = dialog(form, 'Rescale');
      await box.getByRole('combobox', { name: 'Challenge rating' }).selectOption('5');
      const listed = await box.locator('.rescale__changes li').allInnerTexts();
      const bad = rawIn(await box.innerText());
      await box.getByRole('button', { name: 'Apply' }).click();
      await wait(form);
      const after = await stats(form);
      if (after.cr !== 5) bad.push(`challenge rating ${after.cr}`);
      bad.push(...rawIn((await form.sheetText()).replace(/slot:[a-z-]+:/g, '')));
      const text = after.actions?.[0]?.text;
      if (text !== before.actions?.[0]?.text) bad.push('the action’s text changed');
      await undoOnce(form);
      const left = differences(before, await stats(form));
      if (left.length) bad.push(`Undo leaves ${left.slice(0, 3).join(', ')}`);
      return verdict(bad, `${listed.length} changes: ${listed.slice(0, 4).join('; ')}`);
    },
  },
  {
    name: 'Rescale to every challenge rating and back', type: 'creature', from: 'troll', expect: 'nothing raw or out of range at any of them',
    run: async (form) => {
      const bad: string[] = [];
      await more(form, 'Rescale');
      const ratings = dialog(form, 'Rescale').getByRole('combobox', { name: 'Challenge rating' });
      const values = await ratings.locator('option:not([value=""])').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
      for (const value of values) {
        await ratings.selectOption(value);
        bad.push(...rawIn(await dialog(form, 'Rescale').innerText()));
      }
      await ratings.selectOption(values.at(-1)!);
      await dialog(form, 'Rescale').getByRole('button', { name: 'Apply' }).click();
      await wait(form);
      const top = await form.problems();
      if (top.some((p) => !/already used|Name/.test(p))) bad.push(`at the top rating: ${top.join(', ')}`);
      return verdict(bad, `${values.length} ratings`);
    },
  },
  {
    name: 'Rescale leaves a locked Armor Class', type: 'creature', from: 'troll', expect: 'AC stays',
    run: async (form) => {
      const before = (await stats(form)).ac.value;
      await form.press(/^Lock Armor Class/);
      await more(form, 'Rescale');
      await dialog(form, 'Rescale').getByRole('combobox', { name: 'Challenge rating' }).selectOption('20');
      await dialog(form, 'Rescale').getByRole('button', { name: 'Apply' }).click();
      await wait(form);
      const after = (await stats(form)).ac.value;
      return { ok: after === before, saw: `AC ${before} → ${after}` };
    },
  },
  {
    name: 'Start from after writing', type: 'creature', expect: 'what was written stays, or the dialog says it goes, and Undo brings it back',
    run: async (form) => {
      await unfinished(form);
      const before = await stats(form);
      await more(form, 'Start from');
      const box = dialog(form, 'Start from');
      const says = await box.innerText();
      await box.getByRole('button', { name: 'Start', exact: true }).click();
      await wait(form, 500);
      const after = await stats(form);
      const kept = JSON.stringify(after).includes('Odd Hide') && JSON.stringify(after).includes('It roars');
      await undoOnce(form);
      const left = differences(before, await stats(form));
      const bad = [
        ...(kept || /replace|lose|instead/i.test(says) ? [] : ['the trait and action written are gone, and the dialog doesn’t say so']),
        ...(left.length ? [`Undo leaves ${left.slice(0, 2).join(', ')}`] : []),
      ];
      return verdict(bad, 'kept');
    },
  },
  {
    name: 'Fork an unfinished draft', type: 'creature', expect: 'a second draft with the same content, the first still there',
    run: async (form) => {
      await unfinished(form);
      const before = await stats(form);
      await Promise.all([form.page.waitForNavigation(), more(form, 'Fork').catch(() => undefined)]);
      await form.ready();
      const left = differences(before, await stats(form));
      const id = (await form.entry()).id;
      const all = (await form.stored()).map((r) => r.entry.id);
      const bad = [...(left.length ? [`the fork differs: ${left.slice(0, 2).join(', ')}`] : []), ...(id === 'half-beast-fork' ? [] : [`its id is ${id}`]), ...(new Set(all).has('half-beast') ? [] : ['the first draft is gone'])];
      return verdict(bad, `drafts ${JSON.stringify([...new Set(all)])}`);
    },
  },
  {
    name: 'Fork a draft with no name', type: 'creature', expect: 'a second draft, or a reason',
    run: async (form) => {
      await unfinished(form, '');
      await Promise.all([form.page.waitForNavigation({ timeout: 3000 }).catch(() => undefined), more(form, 'Fork').catch(() => undefined)]);
      await form.ready();
      return { ok: JSON.stringify(await stats(form)).includes('Odd Hide'), saw: `url ${new URL(form.page.url()).search}, drafts ${JSON.stringify([...new Set((await form.stored()).map((r) => r.entry.id))])}` };
    },
  },
  ...(['creature', 'spell', 'item', 'class', 'species', 'condition', 'feat', 'background', 'equipment', 'subclass'] as const).map((type): Probe => ({
    name: `Compare a blank ${type}`, type, expect: 'both sides print, nothing raw',
    run: async (form) => {
      await more(form, 'Compare');
      await wait(form, 700);
      const box = dialog(form, 'Compare');
      const sides = await box.locator('.create-compare__side').allInnerTexts();
      const bad = [...rawIn(await box.innerText()), ...sides.flatMap((s, i) => (s.trim().length > 5 ? [] : [`the ${i ? 'right' : 'left'} side is empty`]))];
      return verdict(bad, sides.map((s) => s.replace(/\s+/g, ' ').slice(0, 40)).join(' | '));
    },
  })),
  {
    name: 'Compare against a half-written creature', type: 'creature', expect: 'both sides print, nothing raw',
    run: async (form) => {
      await unfinished(form);
      await more(form, 'Compare');
      await wait(form, 700);
      const text = await dialog(form, 'Compare').innerText();
      return verdict(rawIn(text), 'both print');
    },
  },
  {
    name: 'Take from Nearest into an unfinished creature', type: 'creature', expect: 'the part is added, and one Undo takes it back',
    run: async (form) => {
      await unfinished(form);
      const before = await stats(form);
      await form.page.locator('.neighbours__item').getByRole('button', { name: 'Take', exact: true }).first().click();
      await wait(form, 500);
      const box = dialog(form, 'Take');
      const first = box.getByRole('button', { name: /^Take / }).and(box.locator('button:enabled')).first();
      const name = (await first.getAttribute('aria-label'))!;
      await first.click();
      await wait(form);
      const said = await box.getByRole('status').innerText();
      await box.getByRole('button', { name: 'Close', exact: true }).last().click();
      const after = await stats(form);
      const added = differences(before, after);
      await undoOnce(form);
      const left = differences(before, await stats(form));
      return verdict([...(said.startsWith('Taken') ? [] : [`the list said “${said}”`]), ...(added.length ? [] : [`${name} added nothing`]), ...rawIn((await form.sheetText()).replace(/slot:[a-z-]+:/g, '')), ...(left.length ? [`Undo leaves ${left.join(', ').slice(0, 200)}`] : [])], `${name}: ${added.length} change`);
    },
  },
  ...([['creature', 'Mage'], ['spell', 'Summon Dragon'], ['item', 'Wand of Fireballs']] as const).map(([type, donor]): Probe => ({
    name: `Parts into an unfinished ${type}`, type, expect: 'every part can be taken, then all undone',
    run: async (form) => {
      if (type === 'creature') await unfinished(form); else await form.name('Half Made');
      await wait(form, 700);
      const before = await stats(form);
      await more(form, 'Parts');
      const bin = dialog(form, 'Parts bin');
      await bin.locator('input').first().fill(donor);
      await bin.locator('.parts-bin__results button').first().click();
      await wait(form, 400);
      const takes = bin.getByRole('button', { name: /^Take / });
      const n = await takes.count();
      let took = 0;
      for (let i = 0; i < n; i++) if (await takes.nth(i).isEnabled()) { await takes.nth(i).click(); took++; await wait(form, 700); }
      const bad = [...rawIn(await bin.innerText()), ...(took ? [] : ['nothing to take'])];
      await bin.getByRole('button', { name: 'Done' }).click();
      await wait(form);
      bad.push(...rawIn((await form.sheetText()).replace(/slot:[a-z-]+:/g, '')));
      const problems = (await form.problems()).filter((p) => !/^(Name|Summary|Effect|Action|Trait|Creature)/.test(p));
      const undo = form.page.getByRole('button', { name: 'Undo', exact: true });
      for (let i = 0; i < took; i++) await undo.click();
      const left = differences(before, await stats(form));
      if (left.length) bad.push(`undoing leaves ${left.slice(0, 2).join(', ').slice(0, 200)}`);
      return verdict(bad, `took ${took} of ${n}${problems.length ? `; problems then ${problems.slice(0, 3).join(', ')}` : ''}`);
    },
  })),
  {
    name: 'Drafts: delete one', type: 'spell', expect: 'it asks first, or can be undone',
    run: async (form) => {
      await form.name('Doomed Spell');
      await form.press('Save');
      await more(form, 'Drafts');
      const box = dialog(form, 'Saved drafts');
      await box.getByRole('button', { name: 'Delete' }).first().click();
      await wait(form);
      const asked = (await form.page.getByRole('dialog').allInnerTexts()).some((t) => /undo|sure|can.t be|cancel/i.test(t));
      const undo = form.page.locator('#toast button', { hasText: 'Undo' });
      const offered = await undo.isVisible();
      if (offered) await undo.click();
      await wait(form);
      const kept = (await form.stored()).length;
      return { ok: asked || kept > 0, saw: `asked: ${asked}; Undo offered: ${offered}; ${kept} drafts after it` };
    },
  },
  {
    name: 'Drafts: delete the open one, then keep writing', type: 'spell', expect: 'what is written next is still kept',
    run: async (form, lab) => {
      await form.name('Doomed Spell');
      await form.press('Save');
      await more(form, 'Drafts');
      await dialog(form, 'Saved drafts').getByRole('button', { name: 'Delete' }).first().click();
      const close = dialog(form, 'Saved drafts').getByRole('button', { name: 'Close' });
      if (await close.isVisible()) await close.click();
      await form.editor('Effect', form.sheet()).click();
      await form.page.keyboard.type('Written after.');
      await wait(form, 2500);
      const kept = JSON.stringify(await form.stored()).includes('Written after.');
      await form.press('Save');
      await wait(form);
      const saved = JSON.stringify(await form.stored()).includes('Written after.');
      void lab;
      return { ok: kept && saved, saw: `autosaved: ${kept}; saved with Save: ${saved}` };
    },
  },
  {
    name: 'leave the page within two seconds of an edit', type: 'spell', expect: 'the edit is in the draft',
    run: async (form, lab) => {
      await form.name('Quick Exit');
      await form.editor('Effect', form.sheet()).click();
      await form.page.keyboard.type('Written last.');
      await form.page.goto(at(lab, 'feat'));
      await form.ready();
      return { ok: JSON.stringify(await form.stored()).includes('Written last.'), saw: JSON.stringify((await form.stored()).map((r) => r.entry.stats.effect)) };
    },
  },
  {
    name: 'leave the page with a draft that has no name yet', type: 'spell', expect: 'the text is kept, or the page warns',
    run: async (form, lab) => {
      let warned = false;
      form.page.on('dialog', (d) => { warned = true; void d.accept(); });
      await form.editor('Effect', form.sheet()).click();
      await form.page.keyboard.type('An hour of writing.');
      await wait(form, 2600);
      const says = await form.page.locator('.create-header').innerText();
      await form.page.goto(at(lab, 'feat'));
      await form.ready();
      const kept = JSON.stringify(await form.stored()).includes('An hour of writing.');
      return { ok: kept || warned, saw: `kept: ${kept}; warned: ${warned}; the header said ${JSON.stringify(says.replace(/\s+/g, ' ').slice(0, 160))}` };
    },
  },
  {
    name: 'Save with no name', type: 'spell', expect: 'it is kept under some name, or the page says why not',
    run: async (form) => {
      await form.editor('Effect', form.sheet()).click();
      await form.page.keyboard.type('Nameless.');
      await form.press('Save');
      await wait(form);
      return { ok: JSON.stringify(await form.stored()).includes('Nameless.'), saw: `drafts ${JSON.stringify((await form.stored()).map((r) => r.entry.id))}; toast ${JSON.stringify(await form.page.locator('.toast, [data-toast]').allInnerTexts())}` };
    },
  },
  {
    name: 'reload after Save', type: 'spell', expect: 'the same draft opens',
    run: async (form) => {
      await form.name('Saved Spell');
      await form.press('Save');
      await wait(form);
      await form.page.reload();
      await form.ready();
      const name = (await form.entry()).name;
      return { ok: name === 'Saved Spell', saw: `after a reload the page holds ${JSON.stringify(name)}, at ${new URL(form.page.url()).search || 'no draft in the address'}` };
    },
  },
  {
    name: 'reload a copy after editing it', type: 'spell', from: 'fireball', expect: 'the edited copy opens, or a new copy leaves the first in Drafts',
    run: async (form) => {
      await form.name('My Fireball');
      await wait(form, 2500);
      await form.page.reload();
      await form.ready();
      const name = (await form.entry()).name;
      return { ok: name === 'My Fireball', saw: `the page holds ${JSON.stringify(name)}; drafts ${JSON.stringify([...new Set((await form.stored()).map((r) => r.entry.id))])}` };
    },
  },
  {
    name: 'the same draft open in two tabs', type: 'spell', expect: 'an edit in one isn’t lost to the other',
    run: async (form, lab) => {
      await form.name('Shared Spell');
      await form.press('Save');
      await wait(form);
      const key = `dnd-5e-2024/spell/${(await form.entry()).id}`;
      const second = await form.context.newPage();
      await second.goto(at(lab, 'spell', key));
      await second.waitForSelector('.create-header');
      await second.locator('.rte__content[aria-label="Effect"]').click();
      await second.keyboard.type('From the second tab.');
      await second.waitForTimeout(2400);
      await form.fill('Summary', 'Written in the first tab.');
      await wait(form, 2400);
      const all = JSON.stringify(await form.stored());
      const both = all.includes('From the second tab.') && all.includes('Written in the first tab.');
      const told = (await form.page.getByRole('alert').filter({ hasText: 'changed in another tab' }).count()) > 0;
      return { ok: both || (told && all.includes('From the second tab.')), saw: `second tab’s text kept: ${all.includes('From the second tab.')}; first tab’s: ${all.includes('Written in the first tab.')}; first tab told: ${told}` };
    },
  },
  {
    name: 'adding variants to equipment', type: 'equipment', from: 'hooked-glaive', expect: 'the cost and weight are kept, or come back with the variants removed',
    run: async (form) => {
      const before = await stats(form);
      await form.press('+ Variant');
      await form.press('Remove variants');
      const after = await stats(form);
      return verdict(differences(before, after), 'the same');
    },
  },
  {
    name: 'a class’s Cantrips column off and on', type: 'class', from: 'warlock', expect: 'its numbers come back',
    run: async (form) => {
      const before = await stats(form);
      await form.press('Cantrips', form.sheet().locator('.class-sheet__spellcasting'));
      await form.press('Cantrips', form.sheet().locator('.class-sheet__spellcasting'));
      return verdict(differences(before, await stats(form)).slice(0, 3), 'the same');
    },
  },
  {
    name: 'a very long name', type: 'creature', expect: 'the page doesn’t scroll sideways, and a problem says it is too long',
    width: 390,
    run: async (form) => {
      await form.name('Extraordinarilylongunbrokenname'.repeat(8));
      await wait(form);
      const wide = Number(await form.page.evaluate('document.documentElement.scrollWidth - innerWidth'));
      const problems = (await form.problems()).filter((p) => /^Name/.test(p));
      return verdict([...(wide > 0 ? [`scrolls sideways by ${wide}px`] : []), ...(problems.length ? [] : ['no problem for 248 characters'])], problems.join(', '));
    },
  },
  pasted('from a web page', '<html><body><!--StartFragment--><h2>Fire Burst</h2><p>Each creature takes <a href="https://example.com"><b>8d6 </b></a>Fire damage.<br>It <i>burns</i>.</p><ul><li>One<ul><li>Nested</li></ul></li><li>Two</li></ul><table><tr><td>d4</td><td>Effect</td></tr><tr><td>1</td><td><p>First</p><p>Second</p></td></tr></table><!--EndFragment--></body></html>', 'Fire Burst', 'the heading reads as text, bold and lists stay'),
  pasted('from a PDF', '', 'Each creature in a 20-foot-radius Sphere cen-\ntered on that point makes a Dexterity saving throw,\ntaking 8d6 Fire damage.\n\nAt Higher Levels. The damage increases by 1d6.\n1. First\n2. Second', 'the lines join or stay apart'),
  pasted('from a word processor', '<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><p class=MsoNormal><b><i><span style="font-size:12.0pt">Heading. </span></i></b><span>Smart “quotes” and a long – dash.<o:p></o:p></span></p><p class=MsoListParagraphCxSpFirst style="mso-list:l0 level1 lfo1"><![if !supportLists]><span>·<span>&nbsp;&nbsp;&nbsp; </span></span><![endif]>First item<o:p></o:p></p><p class=MsoNormal><s>struck</s> 10&nbsp;ft.</p></body></html>', 'Heading.', 'bold italic stays, nothing raw'),
  pasted('of Markdown and tokens as plain text', '', '**Bold** and {ref:condition/prone} and {dc:con} | pipe \\ slash', 'it reads as typed'),
  pasted('of two paragraphs into a cell’s worth of text', '<p>One </p><p>- two</p><p>3. three</p>', 'One', 'three paragraphs'),
  {
    name: 'typed odd characters', type: 'spell', expect: 'they read the same after saving and reopening, on the sheet and in the entry',
    run: async (form, lab) => {
      const bad: string[] = [];
      for (const text of ['a *b* c', 'a _b_ c', 'a {b} c', 'a | b', 'a \\ b', 'a ~~b~~ c', '# a', '> a', '+ a', '1) a', '<b>a</b>', '[a](b)', 'https://a.co/b', '&amp; a', '😀 a', '`a`', '{ref:nope}', '‹a›', '--- a', '===']) {
        await form.editor('Effect', form.sheet()).click();
        await form.page.keyboard.press('Control+a');
        await form.page.keyboard.press('Backspace');
        await form.page.keyboard.insertText(text);
        await wait(form, 60);
        const stored = String((await stats(form)).effect);
        const typed = (await form.editor('Effect', form.sheet()).innerText()).trim();
        await form.name('Odd Spell');
        const again = await reopen(form, lab);
        const shows = (await form.editor('Effect', form.sheet()).innerText()).trim();
        if (shows !== typed || String(again.stats.effect) !== stored) bad.push(`${JSON.stringify(text)} → shows ${JSON.stringify(shows)}, stored ${JSON.stringify(stored)} then ${JSON.stringify(again.stats.effect)}`);
      }
      return verdict(bad, 'all 20 the same');
    },
  },
];

await runProbes(TOOLS, 'snapshots/evaluate/tools.json');
