// What a create form calls a ref: the target's name, or its id's words when the library doesn't hold it.
import { capitalize, titleCase } from '#lib/wording/grammar.ts';

export const refName = (ref: string, names?: ReadonlyMap<string, string>): string => names?.get(ref) ?? titleCase(ref.slice(ref.indexOf('/') + 1));

/** A vocabulary value as words: `no-heavy-armor` reads "No heavy armor". */
export const valueWords = (value: string): string => capitalize(value.replace(/-/g, ' '));
