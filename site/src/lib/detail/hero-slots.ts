// What a detail page's own-sheet hero holds, by the template of its type (docs/site/detail.md#detail-page):
// each slot names a hero part, and EntryDetail renders the part. A template with no entry has the
// standard hero: its name, summary, and actions.

/** The parts a hero on its own sheet can hold. */
export type HeroPart = 'subclass-parent' | 'subclass-text' | 'subclass-siblings' | 'subclass-track' | 'class-glance' | 'campaign-glance' | 'module-glance' | 'character-glance' | 'variant-rule-glance';

export interface HeroSlots {
  /** Above the title stack. */
  top?: HeroPart;
  /** In place of the summary, before the actions. */
  intro?: HeroPart;
  /** In the corner, under the source. */
  corner?: HeroPart;
  /** Below, across the hero. */
  footer?: HeroPart;
  /** The template leaves its intro lines out of the body, as the hero's parts say them. */
  omitIntro?: boolean;
  /** The summary ends with a link down to the page's Lore, when the entry has a description. */
  loreLink?: boolean;
}

export const HERO_SLOTS: Record<string, HeroSlots> = {
  'class-page': { footer: 'class-glance' },
  'character-profile': { footer: 'character-glance', loreLink: true },
  'subclass-page': { top: 'subclass-parent', intro: 'subclass-text', corner: 'subclass-siblings', footer: 'subclass-track', omitIntro: true },
  'campaign-page': { footer: 'campaign-glance', omitIntro: true },
  'module-page': { footer: 'module-glance', omitIntro: true },
  'variant-rule-page': { footer: 'variant-rule-glance' },
};
