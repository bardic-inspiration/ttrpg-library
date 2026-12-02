// Reduced motion (docs/styling.md#accessibility) on the design tokens (docs/styling.md#tokens): every
// transition duration becomes 0ms under prefers-reduced-motion. Stylelint keeps literal durations out
// of the site's CSS, so every transition and animation takes a token; the scan below keeps motion out
// of its scripts, where no token reaches.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readTokens, resolveToken, tokensIn } from '../../site/src/lib/design-tokens.ts';

const read = (file: string) => readTokens(readFileSync(new URL(`../../site/src/styles/tokens/${file}`, import.meta.url), 'utf8'));
const primitives = read('primitives.css');
const semantic = read('semantic.css');
const content = read('content.css');
const all = [...primitives, ...semantic, ...content];

describe('reduced motion (docs/styling.md#accessibility)', () => {
  it('sets every duration primitive to 0ms under prefers-reduced-motion', () => {
    const durations = [...tokensIn(primitives, 'base').keys()].filter((n) => n.startsWith('--duration-'));
    expect(durations.length).toBeGreaterThan(0);
    const reduced = tokensIn(primitives, 'reduced-motion');
    for (const name of durations) expect(reduced.get(name), name).toBe('0ms');
  });

  it('defines every semantic duration through a duration primitive', () => {
    const tokens = tokensIn(all, 'base');
    const durations = [...tokens.keys()].filter((n) => /^--duration-/.test(n));
    for (const name of durations) expect(resolveToken(tokens, name), name).toMatch(/^\d+ms$/);
    for (const [name, value] of tokensIn(semantic, 'base')) {
      if (/duration/.test(name)) expect(value, name).toMatch(/^var\(--duration-[a-z]+\)$/);
    }
  });
});

const SRC = new URL('../../site/src/', import.meta.url).pathname;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return sources(path);
    return /\.(astro|tsx|ts|css)$/.test(d.name) ? [path] : [];
  });
}

/** Motion a source could add that the duration tokens don't reach. */
const UNTOKENED: [string, RegExp][] = [
  ['smooth scrolling', /scroll-behavior:\s*smooth|behavior:\s*['"]smooth['"]/],
  ['a scripted animation', /\.animate\(/],
];

const motion = (text: string) => UNTOKENED.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

describe('motion outside the duration tokens (docs/styling.md#accessibility)', () => {
  it.each(sources(SRC).map((file) => [relative(SRC, file), file]))('%s adds none', (_, file) => {
    expect(motion(readFileSync(file, 'utf8'))).toEqual([]);
  });

  it('fails smooth scrolling and a scripted animation', () => {
    expect(motion('html { scroll-behavior: smooth; }')).toEqual(['smooth scrolling']);
    expect(motion("el.scrollIntoView({ behavior: 'smooth' })")).toEqual(['smooth scrolling']);
    expect(motion('el.animate([{ opacity: 0 }], 200)')).toEqual(['a scripted animation']);
  });
});
