// Tag (docs/site/components.md#component-reference "Tag"): a small uppercase mark that says what something is.
// `status` is the Official or Homebrew word, in its status color on its tint, or with `solid`, white
// on its status color, as a source band's. `badge` is a short value, filled in the type accent with
// `solid` and outlined otherwise; `tone="type"` uses the nearest data-type accent. `short` is "HB"
// or "SRD", with the full word as its accessible name. Rendered statically from Astro or from Preact.
import type { ComponentChildren } from 'preact';
import './shared.css';

export type TagVariant = 'status' | 'badge' | 'short';

export interface TagProps {
  variant?: TagVariant;
  /** For `status` and `short`: official, or homebrew. */
  official?: boolean;
  solid?: boolean;
  tone?: 'neutral' | 'type';
  class?: string;
  /** The text of a `badge`; a `status` or `short` tag's is its status word. Astro passes it as `text`, as it passes no children to Preact. */
  text?: string;
  children?: ComponentChildren;
  [attr: `data-${string}`]: string | undefined;
}

/** The attributes a caller passed on, less the scope marker Astro adds to a component in a page with scoped styles. */
export const passedAttrs = (rest: Record<string, unknown>) => Object.fromEntries(Object.entries(rest).filter(([name]) => !name.startsWith('data-astro-cid')));

export const statusLabel = (official: boolean) => (official ? 'Official' : 'Homebrew');

/** A tag's classes: its variant, its status, and its modifiers. */
export const tagClass = ({ variant = 'status', official, solid, tone, class: extra }: Pick<TagProps, 'variant' | 'official' | 'solid' | 'tone' | 'class'>) =>
  [
    'tag',
    `tag--${variant}`,
    official === undefined ? '' : `tag--${official ? 'official' : 'homebrew'}`,
    solid ? 'tag--solid' : '',
    tone === 'type' ? 'tag--type' : '',
    extra ?? '',
  ]
    .filter(Boolean)
    .join(' ');

export default function Tag({ variant = 'status', official, solid, tone, class: extra, text, children, ...rest }: TagProps) {
  const word = official === undefined ? undefined : statusLabel(official);
  if (variant === 'short') {
    const short = official ? 'SRD' : 'HB';
    return (
      <span class={tagClass({ variant, official, solid, tone, class: extra })} title={word} {...passedAttrs(rest)}>
        <span aria-hidden="true">{short}</span>
        <span class="visually-hidden">{word}</span>
      </span>
    );
  }
  return (
    <span class={tagClass({ variant, official, solid, tone, class: extra })} {...passedAttrs(rest)}>
      {children ?? text ?? word}
    </span>
  );
}
