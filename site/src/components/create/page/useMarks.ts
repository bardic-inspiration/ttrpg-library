// The mark on a control with a problem (docs/site/create.md#problems): an error underline, `aria-invalid`, and the problem as its
// description. Set on the DOM after each render and whenever a control appears, so no form or control says anything about it.
import type { RefObject } from 'preact';
import { useId, useLayoutEffect } from 'preact/hooks';

export interface Mark {
  /** The control path the problem leads to. */
  path: string;
  /** The problem, as the margin words it. */
  text: string;
}

const CONTROL = 'input, select, textarea, button, [tabindex], [contenteditable="true"]';

/** What takes focus at a control path: the element itself, or the first control inside it. */
export const controlIn = (el: HTMLElement): HTMLElement => (el.matches(CONTROL) ? el : (el.querySelector<HTMLElement>(CONTROL) ?? el));

const at = (root: HTMLElement, attribute: string, path: string): HTMLElement | undefined =>
  [...root.querySelectorAll<HTMLElement>(`[${attribute}]`)].find((el) => el.getAttribute(attribute) === path);

/**
 * Marks each mark's control, and the line of the card that holds it, under `root`. Returns the id each description is to be
 * printed with.
 */
export function useMarks(root: RefObject<HTMLElement | null>, marks: readonly Mark[], cardOf: (path: string) => string | undefined): (index: number) => string {
  const id = useId();
  const describedBy = (index: number) => `${id}-problem-${index}`;
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let undo: (() => void)[] = [];
    const clear = () => {
      for (const step of undo) step();
      undo = [];
    };
    const mark = (shown: HTMLElement, control: HTMLElement, description: string) => {
      if (!shown.hasAttribute('data-invalid')) {
        shown.setAttribute('data-invalid', '');
        undo.push(() => shown.removeAttribute('data-invalid'));
      }
      if (!control.hasAttribute('aria-invalid')) {
        control.setAttribute('aria-invalid', 'true');
        undo.push(() => control.removeAttribute('aria-invalid'));
      }
      const ids = () => (control.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
      if (ids().includes(description)) return;
      control.setAttribute('aria-describedby', [...ids(), description].join(' '));
      undo.push(() => {
        const left = ids().filter((other) => other !== description);
        if (left.length) control.setAttribute('aria-describedby', left.join(' '));
        else control.removeAttribute('aria-describedby');
      });
    };
    const apply = () => {
      clear();
      marks.forEach(({ path }, i) => {
        const found = at(el, 'data-control-path', path);
        if (found) mark(found, controlIn(found), describedBy(i));
        const card = cardOf(path);
        const line = card === undefined ? undefined : at(el, 'data-card-path', card)?.querySelector<HTMLElement>(':scope > .page-line__trigger');
        if (line && line !== found) mark(line, line, describedBy(i));
      });
    };
    apply();
    // A card, an editor, or a box that opens for typing draws its control without this component rendering.
    const observer = new MutationObserver(apply);
    observer.observe(el, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      clear();
    };
  });
  return describedBy;
}
