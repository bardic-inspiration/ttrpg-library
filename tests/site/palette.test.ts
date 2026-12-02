// One palette for the whole site (docs/styling.md#palette): no theme
// attribute, no system color-scheme block, and no theme switch anywhere in the
// site's source. Every registered type has an accent, and the frame's colors reach their contrast
// pairs (docs/styling.md#accessibility).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import { readTokens, resolveToken, tokensIn } from '../../site/src/lib/design-tokens.ts';

const SRC = new URL('../../site/src/', import.meta.url).pathname;
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((file) => /\.(css|astro|tsx?)$/.test(file))
  .map((file) => ({ file, text: readFileSync(join(SRC, file), 'utf8') }));

describe('one palette (docs/styling.md#palette)', () => {
  it('reads the site source', () => {
    expect(files.some((f) => f.file.endsWith('semantic.css'))).toBe(true);
  });

  it.each(['data-theme', 'prefers-color-scheme', 'colorScheme'])('no source file uses %s', (marker) => {
    expect(files.filter((f) => f.text.includes(marker)).map((f) => f.file)).toEqual([]);
  });

  it('declares each color token once, on :root', () => {
    for (const file of ['semantic.css', 'content.css']) {
      const decls = readTokens(readFileSync(join(SRC, 'styles/tokens', file), 'utf8')).filter((d) => /^--(color|accent|rarity)-/.test(d.name));
      expect(decls.length, file).toBeGreaterThan(0);
      expect(decls.every((d) => d.scope === 'base'), file).toBe(true);
      expect(new Set(decls.map((d) => d.name)).size, file).toBe(decls.length);
    }
  });
});

const TOKENS = new URL('../../site/src/styles/tokens/', import.meta.url).pathname;
const content = readFileSync(join(TOKENS, 'content.css'), 'utf8');
const palette = tokensIn(
  ['primitives.css', 'semantic.css', 'content.css'].flatMap((file) => readTokens(readFileSync(join(TOKENS, file), 'utf8'))),
  'base',
);

/** A hex color's relative luminance (WCAG 2.2). */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

const contrast = (fg: string, bg: string) => {
  const [a, b] = [luminance(resolveToken(palette, fg)), luminance(resolveToken(palette, bg))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

describe('type accents and the frame’s colors (docs/styling.md#accessibility)', () => {
  const types = [...new Set(Object.values(registryJson).flatMap((config) => Object.keys(config.types)))];

  it.each(types)('%s has an accent token and a data-type rule mapping it', (type) => {
    expect(palette.has(`--accent-${type}`)).toBe(true);
    expect(content).toContain(`[data-type='${type}'] { --accent: var(--accent-${type}); }`);
  });

  it.each(types)('%s’s accent reaches 4.5:1 on the sheet and the desk', (type) => {
    expect(contrast(`--accent-${type}`, '--color-sheet')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(`--accent-${type}`, '--color-desk')).toBeGreaterThanOrEqual(4.5);
  });

  it('reaches 4.5:1 for text, muted text, and the accent on the desk', () => {
    for (const fg of ['--color-text', '--color-text-muted', '--color-accent']) expect(contrast(fg, '--color-desk'), fg).toBeGreaterThanOrEqual(4.5);
  });

  it('reaches 4.5:1 for official and homebrew colors on their tinted grounds, and for the binding’s ink on it', () => {
    expect(contrast('--color-official', '--color-official-bg')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('--color-homebrew', '--color-homebrew-bg')).toBeGreaterThanOrEqual(4.5);
    for (const bg of ['--color-binding', '--color-binding-raised']) {
      for (const fg of ['--color-binding-text', '--color-binding-muted']) expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast('--color-gilt', '--color-binding')).toBeGreaterThanOrEqual(3);
  });
});
