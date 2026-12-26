// The scrub gesture (docs/site/components.md#component-reference "Number field"): press a number and drag up to raise it or down
// to lower it. The number field and the page forms' printed numbers share it, so every number on the site scrubs alike. With a mouse
// or pen any press can scrub; on touch only a field already tapped into focus does, and anything else is left to scroll the page.
import { useRef, useState } from 'preact/hooks';
import { SCRUB_THRESHOLD, startScrub, type Scrub } from '#site/lib/shared/scrub.ts';

export interface ScrubOptions {
  /** The value in force, a whole number within `min`..`max`. */
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** A press that ends without having moved: a click or a tap. */
  onPress?: () => void;
  /** Keeps the pointer from the press on, for a target so small that a quick drag would leave it at once. */
  grab?: boolean;
}

interface Press {
  x: number;
  y: number;
  /** It went sideways: no scrub, and no click either. */
  slid: boolean;
  /** Whether a move may scrub; a touch on a field without focus only taps. */
  armed: boolean;
  scrub: Scrub | null;
}

/** Whether the press landed on the text box that holds focus. */
const onFocusedBox = (target: EventTarget | null): boolean => target instanceof HTMLInputElement && target === document.activeElement;

export function useScrub({ value, min, max, onChange, onPress, grab }: ScrubOptions) {
  const press = useRef<Press | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const end = (event: PointerEvent) => {
    const was = press.current;
    press.current = null;
    if (was && (was.scrub || grab)) (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    setScrubbing(false);
    return was;
  };
  return {
    scrubbing,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        const armed = event.pointerType !== 'touch' || onFocusedBox(event.target);
        press.current = { x: event.clientX, y: event.clientY, slid: false, armed, scrub: null };
        if (grab && armed) (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
      },
      onPointerMove: (event: PointerEvent) => {
        const p = press.current;
        if (!p) return;
        if (Math.abs(event.clientX - p.x) > SCRUB_THRESHOLD) p.slid = true;
        if (!p.armed) return;
        if (!p.scrub) {
          if (Math.abs(event.clientY - p.y) < SCRUB_THRESHOLD) return;
          p.scrub = startScrub(min, max, value, event.clientY, event.timeStamp);
          (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
          // Takes focus from a box, but not from the dragged number itself: a panel closes once focus has left it.
          if (event.pointerType !== 'touch' && document.activeElement !== event.currentTarget) (document.activeElement as HTMLElement | null)?.blur();
          document.getSelection()?.removeAllRanges();
          setScrubbing(true);
          return;
        }
        const next = p.scrub.move(event.clientY, event.timeStamp, { fine: event.shiftKey, coarse: event.altKey });
        if (next !== value) onChange(next);
      },
      onPointerUp: (event: PointerEvent) => {
        const was = end(event);
        if (was && !was.scrub && !was.slid) onPress?.();
      },
      onPointerCancel: (event: PointerEvent) => {
        end(event);
      },
    },
  };
}
