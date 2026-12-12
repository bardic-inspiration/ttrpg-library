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
