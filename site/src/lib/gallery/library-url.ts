// Where a ruleset's pages are (docs/site.md#pages-and-navigation), and where an old Library link
// now leads (docs/site.md#redirects): `/<ruleset>/` is the ruleset's landing page,
// `/<ruleset>/<type>/` a type's page, and `/` opens the home ruleset's landing page (P9: stable URLs).

import { typeAliases } from '../data/redirects.ts';
import type { Registry } from './config.ts';

/** The ruleset whose landing page `/` and the sidebar off a ruleset's pages open: the registry's first. */
export const homeRuleset = (registry: Registry): string => Object.keys(registry)[0] ?? '';

/** A ruleset's landing page, as a path under the site base. */
export const libraryPath = (ruleset: string): string => `${ruleset}/`;

/** A type's page, as a path under the site base. */
export const typePath = (ruleset: string, type: string): string => `${ruleset}/${type}/`;

/** A type's create page, as a path under the site base; `from` opens that library entry as a copy (docs/site/create.md#the-create-page). */
export const createPath = (ruleset: string, type: string, from?: string): string =>
  `${ruleset}/create/${type}/${from === undefined ? '' : `?from=${encodeURIComponent(from)}`}`;

/** The part of the registry one ruleset's Library offers: that ruleset alone, or the whole registry when it isn't registered. */
export const rulesetRegistry = (registry: Registry, ruleset: string | undefined): Registry =>
  ruleset !== undefined && registry[ruleset] ? { [ruleset]: registry[ruleset] } : registry;

/** The type a ruleset's search opens on: its registry `defaultType`, else its first type. */
export function defaultType(registry: Registry, ruleset: string): string {
  const config = registry[ruleset];
  if (!config) return '';
  return config.defaultType !== undefined && config.types[config.defaultType] ? config.defaultType : (Object.keys(config.types)[0] ?? '');
}

/**
 * The ruleset a page belongs to, from its path under the site base: its landing page, or one of
 * its types', entries', or rules pages. Undefined for any other page.
 */
export function pageRuleset(registry: Registry, path: string): string | undefined {
  const first = path.split('/')[0] ?? '';
  return Object.hasOwn(registry, first) ? first : undefined;
}

/** The registered type whose page a path under the site base is, `<ruleset>/<type>/`; undefined for any other page. */
export function pageType(registry: Registry, path: string): string | undefined {
  const [ruleset, type, ...rest] = path.split('/');
  if (rest.some((part) => part !== '') || ruleset === undefined || type === undefined) return undefined;
  return registry[ruleset]?.types[type] ? type : undefined;
}

/**
 * The inline script `/` runs (docs/site.md#redirects): it opens the landing page of the ruleset an
 * old Library link's `f.ruleset` names first, when it's registered, or else the home ruleset's,
 * with the link's query and fragment.
 */
export function homeScript(base: string, registry: Registry): string {
  const rulesets = Object.keys(registry);
  return `var r=${JSON.stringify(rulesets)},h=${JSON.stringify(homeRuleset(registry))},s=location.search,m=/[?&]f\\.ruleset=([^&]*)/.exec(s),v=m?decodeURIComponent(m[1]).split(",")[0].toLowerCase():"",t=r.indexOf(v)<0?h:v;location.replace(${JSON.stringify(base)}+t+"/"+s+location.hash);`;
}

/**
 * The inline script a ruleset's landing page runs (docs/site.md#redirects): an old Library link,
 * one whose query names `q`, `sort`, or a filter (`f.…`), goes to a type's page with the rest of
 * its query and its fragment. The type is the first `f.type` value that names one of the
 * ruleset's types, bare, with the ruleset, or by a former key; else the ruleset's `defaultType`.
 * A landing URL with no such parameter stays.
 */
export function landingScript(base: string, registry: Registry, ruleset: string): string {
  const config = registry[ruleset];
  const types: Record<string, string> = {};
  for (const type of Object.keys(config?.types ?? {})) types[type] = type;
  for (const [from, to] of Object.entries(typeAliases(registry, ruleset))) types[from] ??= to;
  const known: Record<string, string> = {};
  for (const [key, type] of Object.entries(types)) {
    known[key] = type;
    known[`${ruleset}/${key}`] = type;
  }
  return [
    `var k=${JSON.stringify(known)},d=${JSON.stringify(defaultType(registry, ruleset))},p=location.search.replace(/^\\?/,"").split("&"),t="",l=0,o=[];`,
    `for(var i=0;i<p.length;i++){var e=p[i];if(!e)continue;var n=e.split("=")[0];try{n=decodeURIComponent(n)}catch(x){}`,
    `if(n==="q"||n==="sort"||n.slice(0,2)==="f.")l=1;`,
    `if(n==="f.type"){var v=e.indexOf("=")<0?[]:e.slice(e.indexOf("=")+1).split(",");for(var j=0;j<v.length&&!t;j++){var w="";try{w=decodeURIComponent(v[j].replace(/\\+/g," ")).toLowerCase()}catch(x){}if(Object.prototype.hasOwnProperty.call(k,w))t=k[w]}}else o.push(e)}`,
    `if(l)location.replace(${JSON.stringify(`${base}${ruleset}/`)}+(t||d)+"/"+(o.length?"?"+o.join("&"):"")+location.hash);`,
  ].join('');
}
