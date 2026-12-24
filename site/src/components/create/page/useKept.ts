// What a part held before it was turned off (docs/site/create.md#page-forms), so turning it on again gives that back instead of
// the default. Held only while the sheet is open: the draft and the entry never see it.
import { useRef } from 'preact/hooks';

/** `value`, or the last one there was. */
export default function useKept<T>(value: T | undefined): T | undefined {
  const kept = useRef(value);
  if (value !== undefined) kept.current = value;
  return kept.current;
}
