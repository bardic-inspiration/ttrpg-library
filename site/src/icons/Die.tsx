// A die drawn as its silhouette with its number on it, in place of "d8" text (docs/styling.md#styling-system
// "Dice"). The drawing lives in die.ts, which markup built as a string shares.
import { dieNode, type DieProps } from './die.ts';

export { dieOf } from './die.ts';
export type { DieProps } from './die.ts';

export default function Die(props: DieProps) {
  return dieNode(props);
}
