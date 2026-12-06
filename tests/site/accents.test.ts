// Every registered type has an accent token in content.css (docs/styling.md#tokens), and each
// reaches 4.5:1 on the sheet and the desk (docs/styling.md#accessibility), as do the official and
// homebrew colors on their tinted grounds (the status tags), white on them (a solid status tag),
// the ink on the tints (a source band's name), the inks, the focus color, and the rules
// accent on the desk and the sheets, the binding's inks on the sidebar, and the buttons' and the
// toast's paper, ink, and count badges.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import registry from '../../config/types.json' with { type: 'json' };
import { readTokens, resolveToken, tokensIn } from '../../site/src/lib/design-tokens.ts';

const read = (file: string) => readTokens(readFileSync(new URL(`../../site/src/styles/tokens/${file}`, import.meta.url), 'utf8'));
const content = readFileSync(new URL('../../site/src/styles/tokens/content.css', import.meta.url), 'utf8');
const tokens = tokensIn([...read('primitives.css'), ...read('semantic.css'), ...read('content.css')], 'base');

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(resolveToken(tokens, a)), luminance(resolveToken(tokens, b))].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const types = [...new Set(Object.values(registry).flatMap((ruleset) => Object.keys(ruleset.types)))].sort();

describe('type accents (docs/styling.md#tokens)', () => {
  it.each(types)('%s has an accent token and a data-type mapping', (type) => {
    expect(tokens.has(`--accent-${type}`)).toBe(true);
    expect(content).toContain(`[data-type='${type}'] { --accent: var(--accent-${type}); }`);
  });

  it.each(types)('%s reaches 4.5:1 on the sheet and the desk', (type) => {
    expect(contrast(`--accent-${type}`, '--color-sheet')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(`--accent-${type}`, '--color-desk')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the frame’s colors (docs/styling.md#palette)', () => {
  it.each([
    ['--color-official', '--color-official-bg'],
    ['--color-homebrew', '--color-homebrew-bg'],
    ['--color-on-status', '--color-official'],
    ['--color-on-status', '--color-homebrew'],
    ['--color-text', '--color-official-bg'],
    ['--color-text', '--color-homebrew-bg'],
    ['--color-binding-text', '--color-binding'],
    ['--color-binding-muted', '--color-binding'],
    ['--color-binding-muted', '--color-binding-raised'],
    ['--color-binding-title', '--color-binding-raised'],
    ['--color-gilt', '--color-binding'],
    ['--color-text', '--color-desk'],
    ['--color-text-muted', '--color-desk'],
  ])('%s reaches 4.5:1 on %s', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['--color-text', '--color-text-secondary', '--color-text-muted', '--color-focus', '--accent-rule'])('%s reaches 4.5:1 on the desk, the sheet, and the raised sheet', (fg) => {
    for (const bg of ['--color-desk', '--color-sheet', '--color-sheet-raised']) expect(contrast(fg, bg), bg).toBeGreaterThanOrEqual(4.5);
  });

  it('sets a pressed primary button’s paper on the confirm green, and the spine’s gilt on the homebrew spine, at 4.5:1', () => {
    expect(contrast('--color-sheet', '--color-confirm')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--color-gilt', '--color-homebrew-spine')).toBeGreaterThanOrEqual(4.5);
  });

  it('sets a count badge’s white on the accent, and a zero count’s muted ink on the inset sheet, at 4.5:1', () => {
    expect(contrast('--color-on-accent', '--color-accent')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--color-text-muted', '--color-sheet-inset')).toBeGreaterThanOrEqual(4.5);
  });

  it('sets the paper on the ink, a primary button’s and the toast’s, at 4.5:1', () => {
    expect(contrast('--color-sheet', '--color-text')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--color-sheet', '--color-ink-deep')).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps focus visible on the binding at 3:1', () => {
    expect(contrast('--color-binding-focus', '--color-binding')).toBeGreaterThanOrEqual(3);
  });

  it('sets ink and spell accent on the callout background at 4.5:1', () => {
    expect(contrast('--color-text', '--color-callout-bg')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--accent-spell', '--color-callout-bg')).toBeGreaterThanOrEqual(4.5);
  });

  it('sets white on the class and subclass accents, keeps them distinct, and keeps the class accent at 4.5:1 on its track tint', () => {
    expect(resolveToken(tokens, '--accent-subclass')).not.toBe(resolveToken(tokens, '--accent-class'));
    expect(contrast('--color-on-accent', '--accent-class')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--color-on-accent', '--accent-subclass')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--accent-class', '--pine-50')).toBeGreaterThanOrEqual(4.5);
  });
});

const schools = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'] as const;

describe('spell school accents', () => {
  it.each(schools)('%s has a school token, data-school mapping, and reaches 4.5:1 against white', (school) => {
    expect(tokens.has(`--school-${school}`)).toBe(true);
    expect(content).toContain(`[data-school='${school}'] { --school-color: var(--school-${school}); }`);
    expect(contrast('--white', `--school-${school}`)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['--color-text-secondary', '--color-sheet-inset'],
    ['--amber-700', '--amber-50'],
    ['--plum-700', '--plum-50'],
    ['--accent-spell', '--color-callout-bg'],
    ['--accent-class', '--color-official-bg'],
    ['--accent-spell', '--color-sheet-raised'],
    ['--olive-700', '--color-sheet-raised'],
  ])('keeps pill/tag contrast >= 4.5:1 for %s on %s', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
