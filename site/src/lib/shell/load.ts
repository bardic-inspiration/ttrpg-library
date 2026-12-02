// Builds each ruleset's contents sidebar model from the library once per build
// (docs/site.md#the-frame): every page renders the sidebar, so the counts are worked out once.

import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '../gallery/config.ts';
import { loadEntries, rulesetModule } from '../library.ts';
import { loadRules, pageContents, primitiveCards, rulesContext } from '../rules.ts';
import { url } from '../url.ts';
import { contentsModel, type ContentsModel, type ContentsRulesPage } from './contents.ts';

const registry = registryJson as unknown as Registry;
const models = new Map<string, ContentsModel>();

/** A ruleset's sidebar model, built on first use. */
export function libraryContents(ruleset: string): ContentsModel {
  const known = models.get(ruleset);
  if (known) return known;
  const rules = loadRules();
  const all = loadEntries(rules);
  const entries = [...all.map(({ entry }) => entry), ...primitiveCards(rules).map(({ loaded }) => loaded.entry)].filter((e) => e.ruleset === ruleset);
  const data = rules.find((d) => d.ruleset === ruleset);
  const pages: ContentsRulesPage[] = [];
  if (data) {
    const ctx = rulesContext(data, all, rules);
    for (const page of data.pages) {
      pages.push({ id: page.id, title: page.title, href: url(`${ruleset}/rules/${page.id}/`), sections: pageContents(ctx, page).length });
    }
    if (data.types.some((t) => t.extensions)) {
      pages.push({ id: 'extensions', title: 'Extensions', href: url(`${ruleset}/rules/extensions/`) });
    }
  }
  const model = contentsModel({
    registry,
    ruleset,
    entries,
    rules: pages,
    publisher: rulesetModule(ruleset).definition.publisher,
    home: url(`${ruleset}/`),
    typeHref: (type) => url(`${ruleset}/${type}/`),
  });
  models.set(ruleset, model);
  return model;
}
