// Moving between the preview and the form (docs/site/create.md#editing-from-the-preview). A preview line's `data-field` names a form
// section's id (`defense`) or one item of a RepeatList (`legendary.2`, the list's `data-target`); a focused control is
// mapped back to the same path.

const CONTROLS = 'input, select, textarea, [contenteditable="true"], button, summary';

/** The form's element for `path`: the item it names, else its section. */
export function controlFor(form: ParentNode, path: string): HTMLElement | null {
  const item = form.querySelector<HTMLElement>(`[data-target="${CSS.escape(path)}"]`);
  return item ?? form.querySelector<HTMLElement>(`#create-${CSS.escape(path.split('.')[0]!)}`);
}

/** Opens the item or section for `path`, scrolls to it, and focuses its first control. Returns the element focused. */
export function reveal(form: ParentNode, path: string): HTMLElement | null {
  const target = controlFor(form, path);
  if (!target) return null;
  for (let node: HTMLElement | null = target; node; node = node.parentElement) if (node instanceof HTMLDetailsElement) node.open = true;
  target.querySelector<HTMLDetailsElement>(':scope > details')?.setAttribute('open', '');
  const control = target.matches('li') ? target.querySelector<HTMLElement>('details .repeat-list__body ' + CONTROLS.replace(/, /g, ', details .repeat-list__body ')) ?? target.querySelector<HTMLElement>('summary') : target.querySelector<HTMLElement>(CONTROLS);
  (control ?? target).scrollIntoView?.({ block: 'center' });
  control?.focus({ preventScroll: true });
  return control ?? target;
}

/** The path of the form item or section that holds `node`. */
export function pathOf(node: Element | null): string | undefined {
  const item = node?.closest<HTMLElement>('[data-target]');
  if (item) return item.dataset.target;
  const section = node?.closest<HTMLElement>('.create-section');
  return section?.id.replace(/^create-/, '');
}

/** The preview elements marked with `path`, which is the first thing to scroll to. */
export function previewLines(preview: ParentNode, path: string): HTMLElement[] {
  return [...preview.querySelectorAll<HTMLElement>(`[data-field="${CSS.escape(path)}"]`)];
}
