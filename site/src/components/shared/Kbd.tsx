// A keyboard hint (docs/site/components.md#component-reference "Keyboard hint"): one key, its name the
// children. Kbd.astro renders the same markup on Astro pages.
import type { ComponentChildren } from 'preact';
import './shared.css';

export default function Kbd({ children }: { children: ComponentChildren }) {
  return <kbd class="kbd">{children}</kbd>;
}
