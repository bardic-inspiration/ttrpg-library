// Compare (docs/site/create.md#fork-and-compare): two stat blocks side by side with the lines that differ marked. A line is
// a preview element with a `data-field` path; it differs when the other side's line at the same path reads differently, or
// has none.

/** The text of each preview line, by its path. A path that appears more than once (a list's lines) keeps its lines in order. */
export function linesOf(preview: ParentNode): Map<string, string[]> {
  const lines = new Map<string, string[]>();
  for (const element of preview.querySelectorAll<HTMLElement>('[data-field]')) {
    const path = element.dataset.field!;
    lines.set(path, [...(lines.get(path) ?? []), (element.textContent ?? '').replace(/\s+/g, ' ').trim()]);
  }
  return lines;
}

/** The paths whose lines differ between `a` and `b`, both ways, so each side marks its own. */
export function differingPaths(a: Map<string, string[]>, b: Map<string, string[]>): Set<string> {
  const differing = new Set<string>();
  for (const path of new Set([...a.keys(), ...b.keys()])) {
    const left = a.get(path) ?? [];
    const right = b.get(path) ?? [];
    if (left.length !== right.length || left.some((text, i) => text !== right[i])) differing.add(path);
  }
  return differing;
}

/** Marks the lines of `preview` at `paths` with `data-differs`, and clears the mark from the rest. */
export function markDiffering(preview: ParentNode, paths: ReadonlySet<string>): void {
  for (const element of preview.querySelectorAll<HTMLElement>('[data-field]')) {
    if (paths.has(element.dataset.field!)) element.setAttribute('data-differs', 'true');
    else element.removeAttribute('data-differs');
  }
}
