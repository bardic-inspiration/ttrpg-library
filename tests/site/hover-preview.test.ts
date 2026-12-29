// Rule and entry previews in place (docs/site/search.md#rule-and-entry-previews): link classification,
// excluded containers (sidebar, pager, breadcrumb, list rows/cards, drawer, search dialog), and
// viewport-clamped placement math.
import { describe, expect, it } from 'vitest';
import { Window } from 'happy-dom';
import {
  computePreviewPosition,
  extractRuleLink,
  isExcludedLink,
  PREVIEW_GAP,
  PREVIEW_MARGIN,
  previewTargetFor,
} from '#site/lib/shell/hover-preview.ts';

function dom(html: string): Document {
  const win = new Window();
  win.document.body.innerHTML = html;
  // Expose Element for `instanceof Element` in previewTargetFor.
  (globalThis as unknown as { Element: unknown }).Element = win.Element;
  return win.document as unknown as Document;
}

describe('previewTargetFor and exclusions', () => {
  it('detects rule links in rules text (ref-link) and term chips', () => {
    const doc = dom(`
      <p><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/rules/glossary/#glossary-disadvantage">Disadvantage</a></p>
      <a class="chip chip--rule" href="/ttrpg-library/dnd-5e-2024/rules/conditions/#condition-grappled">Grappled</a>
    `);
    const ref = doc.querySelector<HTMLAnchorElement>('.ref-link')!;
    expect(previewTargetFor(ref, '/ttrpg-library/')).toMatchObject({ kind: 'rule', page: 'glossary', id: 'glossary-disadvantage' });

    const chip = doc.querySelector<HTMLAnchorElement>('.chip--rule')!;
    expect(extractRuleLink(chip)).toEqual({ page: 'conditions', id: 'condition-grappled' });
    expect(previewTargetFor(chip, '/ttrpg-library/')).toMatchObject({ kind: 'rule', page: 'conditions', id: 'condition-grappled' });
  });

  it('detects entry links in rules text', () => {
    const doc = dom(`
      <p><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/spell/fireball/">Fireball</a></p>
    `);
    const ref = doc.querySelector<HTMLAnchorElement>('.ref-link')!;
    expect(previewTargetFor(ref, '/ttrpg-library/')).toMatchObject({ kind: 'entry', key: 'dnd-5e-2024/spell/fireball' });
  });

  it('suppresses previews inside sidebar, pager, breadcrumb, list rows/cards, dialog, and search dialog', () => {
    const containers = [
      '<nav id="contents"><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/rules/glossary/#glossary-dash" data-rule-page="glossary" data-rule-id="glossary-dash">Dash</a></nav>',
      '<nav class="detail-pager"><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/spell/fireball/" data-entry-key="dnd-5e-2024/spell/fireball">Fireball</a></nav>',
      '<nav class="breadcrumb"><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/rules/glossary/#glossary-dash" data-rule-page="glossary" data-rule-id="glossary-dash">Dash</a></nav>',
      '<table class="list-table"><tr><td><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/spell/fireball/" data-entry-key="dnd-5e-2024/spell/fireball">Fireball</a></td></tr></table>',
      '<div class="list-cards"><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/spell/fireball/" data-entry-key="dnd-5e-2024/spell/fireball">Fireball</a></div>',
      '<div class="dialog"><a class="chip chip--rule" href="/ttrpg-library/dnd-5e-2024/rules/conditions/#condition-grappled">Grappled</a></div>',
      '<div class="search-dialog"><a class="ref-link" href="/ttrpg-library/dnd-5e-2024/rules/glossary/#glossary-dash" data-rule-page="glossary" data-rule-id="glossary-dash">Dash</a></div>',
    ];
    for (const html of containers) {
      const doc = dom(html);
      const a = doc.querySelector<HTMLAnchorElement>('a')!;
      expect(isExcludedLink(a)).toBe(true);
      expect(previewTargetFor(a)).toBeUndefined();
    }
  });
});

describe('computePreviewPosition', () => {
  it('keeps the panel between the sticky header and the bottom edge as its anchor scrolls out of sight', () => {
    for (const top of [-50, 310, 950]) {
      const pos = computePreviewPosition({ top, bottom: top + 20, left: 40 }, { width: 300, height: 400 }, { width: 390, height: 700 - 65, top: 65, left: 50 });
      expect(pos.left).toBeGreaterThanOrEqual(50 + PREVIEW_MARGIN);
      expect(pos.top).toBeGreaterThanOrEqual(65 + PREVIEW_MARGIN);
      expect(pos.top + 400).toBeLessThanOrEqual(700 - PREVIEW_MARGIN);
    }
  });

  it('places below the link when room allows and clamps 12px inside the viewport', () => {
    const pos = computePreviewPosition(
      { top: 100, bottom: 120, left: 40 },
      { width: 300, height: 200 },
      { width: 1000, height: 800 },
    );
    expect(pos).toEqual({ top: 120 + PREVIEW_GAP, left: 40 });
  });

  it('flips above the link when there is not enough room below', () => {
    const pos = computePreviewPosition(
      { top: 650, bottom: 670, left: 850 },
      { width: 300, height: 200 },
      { width: 1000, height: 800 },
    );
    expect(pos.top).toBe(650 - PREVIEW_GAP - 200);
    expect(pos.left).toBe(1000 - 300 - PREVIEW_MARGIN);
  });
});

describe('placeClickPanel', () => {
  const room = { margin: 12, gap: 6 };
  const view = { top: 0, left: 0, width: 390, height: 400 };
  it('opens below the anchor when it fits', async () => {
    const { placeClickPanel } = await import('#site/lib/shell/hover-preview.ts');
    const at = placeClickPanel({ top: 50, bottom: 70, left: 20 }, { width: 200, height: 100 }, view, room, 'auto');
    expect(at.top).toBe(76);
    expect(at.top + 100).toBeLessThanOrEqual(view.height - room.margin);
  });
  it('flips above the caret when the keyboard leaves no room below, and stays inside the visible rectangle', async () => {
    const { placeClickPanel } = await import('#site/lib/shell/hover-preview.ts');
    const at = placeClickPanel({ top: 300, bottom: 320, left: 380 }, { width: 200, height: 150 }, view, room, 'auto');
    expect(at.top + 150).toBeLessThanOrEqual(300);
    expect(at.top).toBeGreaterThanOrEqual(room.margin);
    expect(at.left + 200).toBeLessThanOrEqual(view.width - room.margin);
  });
  it('shrinks a tall panel to the room on its side, within an offset visual viewport', async () => {
    const { placeClickPanel } = await import('#site/lib/shell/hover-preview.ts');
    const shifted = { top: 100, left: 0, width: 390, height: 300 };
    const at = placeClickPanel({ top: 350, bottom: 370, left: 10 }, { width: 200, height: 500 }, shifted, room, 'auto');
    expect(at.top).toBeGreaterThanOrEqual(shifted.top + room.margin);
    expect(at.top + Math.min(500, at.maxHeight)).toBeLessThanOrEqual(350);
  });
  it('covers its anchor, inside the view, only when asked to and neither side has room to be of use', async () => {
    const { placeClickPanel } = await import('#site/lib/shell/hover-preview.ts');
    const anchor = { top: 180, bottom: 240, left: 10 };
    const box = { width: 200, height: 350 };
    const cover = placeClickPanel(anchor, box, view, room, 'cover');
    expect(cover.maxHeight).toBeGreaterThanOrEqual(box.height);
    expect(cover.top).toBeGreaterThanOrEqual(room.margin);
    expect(cover.top + box.height).toBeLessThanOrEqual(view.height - room.margin);
    const beside = placeClickPanel(anchor, box, view, room, 'auto');
    expect(beside.top + beside.maxHeight <= anchor.top || beside.top >= anchor.bottom).toBe(true);
  });
  it('stays on the side it is on when told to, though its content has grown past it', async () => {
    const { placeClickPanel } = await import('#site/lib/shell/hover-preview.ts');
    const anchor = { top: 250, bottom: 270, left: 10 };
    expect(placeClickPanel(anchor, { width: 200, height: 300 }, view, room, 'auto').side).toBe('above');
    expect(placeClickPanel(anchor, { width: 200, height: 300 }, view, room, 'auto', 'below').top).toBe(276);
  });
});
