/**
 * The 3D6 Hex Crawl's Terrain relationships, by face, as the variant rule's Dice Rolls section lists
 * them (content/dnd-5e-2024/variant-rule/3d6-hex-crawl.json). A test reads the rule's text, so the two
 * can't drift apart.
 */
export const TERRAIN = [
  { name: 'Open', line: 'Clear ground and long sightlines.' },
  { name: 'Screened', line: 'A rise or fold hides what lies ahead.' },
  { name: 'Divided', line: 'The way splits around an obstacle.' },
  { name: 'Layered', line: 'One level passes over or under another.' },
  { name: 'Narrowed', line: 'The way pinches to single file.' },
  { name: 'Severed', line: 'A gap or drop cuts the way.' },
] as const;

/** The 3D6 Hex Crawl variant rule, whose settings a campaign carries in `hexCrawl`. */
export const HEX_CRAWL_REF = 'variant-rule/3d6-hex-crawl';
