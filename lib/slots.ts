// Slots in text (docs/site/create.md#slots): `{slot:<kind>:<label>}` marks a value a phrase still needs, such as the ability a
// saving throw uses. A skeleton is written with them, the create forms' editor shows each as a chip to fill, and the text rules
// refuse one left in an entry. No Node imports, so the validator and the site read them the same way.

/** What a slot can hold. The editor has a control for each (`site/src/lib/create/slots.ts`), and a skeleton may use no other. */
export const SLOT_KINDS = [
  'ability',
  'area',
  'attack',
  'attack-bonus',
  'cantrip-scaling',
  'condition',
  'count',
  'creature-size',
  'damage',
  'damage-type',
  'dice',
  'duration',
  'feet',
  'modifier',
  'save-dc',
  'spell-level',
  'text',
  'time-of-day',
] as const;

export type SlotKind = (typeof SLOT_KINDS)[number];

export interface Slot {
  kind: SlotKind;
  /** What it asks for, in the words the chip shows: "Ability". */
  label: string;
}

/** A slot token, its inside captured. */
export const SLOT_TOKEN = /\{(slot:[^{}]*)\}/g;

const kinds: ReadonlySet<string> = new Set(SLOT_KINDS);

/** The slot a token's inside (`slot:<kind>:<label>`) names, or undefined for one with no kind the editor knows or no label. */
export function parseSlot(body: string): Slot | undefined {
  const match = /^slot:([a-z-]+):([^:]*\S[^:]*)$/.exec(body);
  return match && kinds.has(match[1]!) ? { kind: match[1] as SlotKind, label: match[2]!.trim() } : undefined;
}

/** A slot token's inside. */
export const slotBody = (slot: Slot): string => `slot:${slot.kind}:${slot.label}`;

/** The words a slot's chip shows: its label, or for one that can't be read, what was written. */
export const slotLabel = (body: string): string => parseSlot(body)?.label ?? (body.split(':').pop()?.trim() || 'value');

/** The labels of the slots left in `text`, in order. */
export const openSlots = (text: string): string[] => [...text.matchAll(SLOT_TOKEN)].map((match) => slotLabel(match[1]!));
