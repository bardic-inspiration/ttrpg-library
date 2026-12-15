// The frame every type template renders in (docs/site/templates.md#templates, docs/styling.md#tokens): accent from
// `data-type` (and `data-rarity` for items), thin rules between sections, and
// a `mode` that adjusts only spacing (`screen`, `capture`, `print`).
import type { ComponentChildren } from 'preact';
import type { TemplateMode } from '#site/lib/entries/template.ts';
import './statblock.css';

interface Props {
  name: string;
  type: string;
  rarity?: string;
  mode?: TemplateMode;
  children?: ComponentChildren;
}

export default function StatBlock({ name, type, rarity, mode = 'screen', children }: Props) {
  return (
    <section class="statblock" data-type={type} data-rarity={rarity} data-mode={mode} aria-label={name}>
      {children}
    </section>
  );
}
