/** Sends a click on a printed link to a new tab, so it opens beside the draft and never over it. Says whether there was one. */
export function openBeside(event: Event): boolean {
  const link = (event.target as Element).closest('a');
  if (link) Object.assign(link, { target: '_blank', rel: 'noopener' });
  return link !== null;
}
