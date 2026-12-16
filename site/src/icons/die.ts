// A die drawn as its silhouette with its number on it, in place of "d8" text (docs/styling.md#styling-system
// "Dice"). The shapes are the site's own dice art, each drawn in one 21-unit square around its
// center, so a bigger die reads bigger at any size. The shape takes the die color and the number
// the color on it (base.css). The drawing is hidden from assistive technology, which reads the label.
import { h, type ComponentChild, type VNode } from 'preact';

interface DieArt {
  /** The silhouette's center, which the 21-unit view box is drawn around. */
  cx: number;
  cy: number;
  /** The number's baseline, placed by eye for each shape. */
  baseline: number;
  shape: ComponentChild;
}

const VIEW = 21;

const DICE: Record<string, DieArt> = {
  d4: { cx: 9.305, cy: 8.78, baseline: 13.07, shape: h('polygon', { points: "9.31 .72 0 16.84 18.61 16.84 9.31 .72" }) },
  d6: { cx: 32.46, cy: 9.77, baseline: 13.24, shape: h('rect', { x: "25.39", y: "2.7", width: "14.14", height: "14.14" }) },
  d8: { cx: 8.5, cy: 10, baseline: 13.47, shape: h('polygon', { points: "8.5 .25 17 10 8.5 19.75 0 10 8.5 .25" }) },
  d10: { cx: 57.72, cy: 9.045, baseline: 13.39, shape: h('polygon', { points: "57.72 0 48.21 6.91 51.84 18.09 63.6 18.09 67.23 6.91 57.72 0" }) },
  d12: {
    cx: 83.01,
    cy: 10.31,
    baseline: 13.39,
    shape: h('polygon', { points: "88.33 2.99 83.01 1.26 77.69 2.99 74.4 7.52 74.4 13.11 77.69 17.63 83.01 19.36 88.33 17.63 91.62 13.11 91.62 7.52 88.33 2.99" }),
  },
  d20: { cx: 109.3, cy: 10.31, baseline: 13.24, shape: h('polygon', { points: "100.64 5.31 100.64 15.31 109.3 20.31 117.96 15.31 117.96 5.31 109.3 .31 100.64 5.31" }) },
};

/** The dice with art, `d4` to `d20`, in order. */
export const dieNames = (): string[] => Object.keys(DICE);

/** The die a table column header names ("d8", or "1d8" for one die), as the data writes it, or undefined when it isn't a die with art. */
export function dieOf(text: string): string | undefined {
  const die = /^1?(d\d+)$/i.exec(text.trim())?.[1]?.toLowerCase();
  return die !== undefined && die in DICE ? die : undefined;
}

export interface DieProps {
  /** The die, as the data writes it: `d4`, `d6`, `d8`, `d10`, `d12`, or `d20`. */
  die: string;
  /** Its accessible name and tooltip, such as "D8". */
  label: string;
  class?: string;
}

/** The die as a node, for a template or for markup built as a string. */
export function dieNode({ die, label, class: className }: DieProps): VNode<any> {
  const art = DICE[die];
  if (!art) return h('span', { class: className }, label);
  const half = VIEW / 2;
  return h(
    'span',
    { class: className ? `die ${className}` : 'die', 'data-die': die, title: label },
    h(
      'svg',
      {
        class: 'die__art',
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: `${art.cx - half} ${art.cy - half} ${VIEW} ${VIEW}`,
        'aria-hidden': 'true',
        focusable: 'false',
      },
      art.shape,
      h('text', { class: 'die__number', x: art.cx, y: art.baseline, 'font-size': '12', 'text-anchor': 'middle' }, die.slice(1)),
    ),
    h('span', { class: 'visually-hidden' }, label),
  );
}
