// The breadcrumb that opens every page below a ruleset's landing page, and every page that gives its crumb (docs/site/shell.md#breadcrumbs):
// Library, then the page's place, then the page itself. Every item but the page is a link.

import type { Registry } from '../gallery/config.ts';
import { homeRuleset, libraryPath, typePath } from '../gallery/library-url.ts';

export interface Crumb {
  label: string;
  /** Its link, a path under the site base; none for the current page. */
  path?: string;
}

/** The first item of every breadcrumb, linking to the ruleset's landing page. */
export const LIBRARY = 'Library';

/**
 * The breadcrumb of the page at `path` under the site base, `current` naming the page: a type's
 * page, Library › <Plural>; a detail page, Library › <Plural> › <name>; a rules page, Library ›
 * Rules › <page>; a source page, Library › Sources › <source>; a create page, Library › <type's plural> › <the page>. Rules and Sources link to the landing
 * page's sections. Undefined for a page that isn't below a ruleset's landing page.
 */
export function breadcrumbTrail(registry: Registry, path: string, current: string): Crumb[] | undefined {
  const [ruleset = '', second, third, ...rest] = path.split('/').filter(Boolean);
  const config = registry[ruleset];
  if (!config || second === undefined || rest.length > 0) return undefined;
  const library: Crumb = { label: LIBRARY, path: libraryPath(ruleset) };
  const here: Crumb = { label: current };
  if (second === 'rules' || second === 'sources') {
    return third === undefined ? undefined : [library, { label: second === 'rules' ? 'Rules' : 'Sources', path: `${libraryPath(ruleset)}#${second}` }, here];
  }
  if (second === 'create') {
    const created = third === undefined ? undefined : config.types[third];
    return created && third !== undefined ? [library, { label: created.plural, path: typePath(ruleset, third) }, here] : undefined;
  }
  const type = config.types[second];
  if (!type) return undefined;
  return third === undefined ? [library, here] : [library, { label: type.plural, path: typePath(ruleset, second) }, here];
}

/** The breadcrumb of a page outside any ruleset, such as the profile: the home ruleset's Library, then the page. */
export const siteTrail = (registry: Registry, current: string): Crumb[] => [{ label: LIBRARY, path: libraryPath(homeRuleset(registry)) }, { label: current }];

/** Whether `path` under the site base is a registered type's detail page (`<ruleset>/<type>/<id>/`). */
export function isDetailPage(registry: Registry, path: string): boolean {
  const [ruleset = '', second, third, ...rest] = path.split('/').filter(Boolean);
  if (second === undefined || third === undefined || rest.length > 0) return false;
  if (second === 'rules' || second === 'sources') return false;
  return registry[ruleset]?.types[second] !== undefined;
}

