/** Text folded for matching: lowercase, with accents stripped, so "é" matches "e". */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
