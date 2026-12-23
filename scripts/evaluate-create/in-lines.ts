// A test aid for the create forms' /evaluate rounds: how a round's results are written.
/** JSON with a line to each item of a long list, so a round's diff reads by rule and by change. */
export const inLines = (value: Record<string, unknown>): string =>
  `{\n${Object.entries(value).map(([key, v]) => {
    if (Array.isArray(v)) return ` ${JSON.stringify(key)}: [\n${v.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]`;
    if (v && typeof v === 'object') return ` ${JSON.stringify(key)}: {\n${Object.entries(v).map(([k, x]) => `  ${JSON.stringify(k)}: ${Array.isArray(x) && x.length > 12 ? `[\n${x.map((y) => `   ${JSON.stringify(y)}`).join(',\n')}\n  ]` : JSON.stringify(x)}`).join(',\n')}\n }`;
    return ` ${JSON.stringify(key)}: ${JSON.stringify(v)}`;
  }).join(',\n')}\n}\n`;
