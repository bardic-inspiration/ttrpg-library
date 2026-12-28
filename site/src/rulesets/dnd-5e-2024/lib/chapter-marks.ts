// A campaign's chapter marks (docs/site/components.md "ChapterMarks"): one small cell per chapter, the
// chapters given filled. Built as markup so a list row (PreviewList's `markHtml`) and a template draw the same.

/** The marks for chapters `1…count`, those in `chapters` filled; read aloud as "Chapters 1, 3", or "No chapters" with no cells. */
export function chapterMarks(count: number, chapters: readonly number[]): string {
  const on = [...new Set(chapters)].sort((a, b) => a - b);
  if (on.length === 0) return '<span class="visually-hidden">No chapters</span>';
  const label = `${on.length === 1 ? 'Chapter' : 'Chapters'} ${on.join(', ')}`;
  const cells = Array.from({ length: count }, (_, i) =>
    `<span class="chapter-marks__cell"${on.includes(i + 1) ? ' data-on' : ''}>${i + 1}</span>`).join('');
  return `<span class="chapter-marks" role="img" aria-label="${label}">${cells}</span>`;
}
