// "Name [Type]" (docs/site/rules.md#rules-pages): a rules name with its tag or type in brackets, built
// one way for a section title, a cross-listed row, a table row, and a preview list row.

/** A tag as printed after a name: "[Condition]". */
export const bracketed = (tag: string): string => `[${tag}]`;

/** A name followed by its bracketed tag, or the name alone with no tag. */
export const nameWithTag = (name: string, tag: string | undefined): string => (tag ? `${name} ${bracketed(tag)}` : name);
