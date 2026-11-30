// Polyhedral die silhouettes with the die numeral centered inside, colored with currentColor and
// hidden from assistive technology (the surrounding chip carries the accessible name).
import type { IconProps } from './Icon.tsx';

export interface DieIconProps extends IconProps {
  /** Die key such as "d4", "d6", "d8", "d10", "d12", "d20". */
  die: string;
}

const SHAPES: Record<string, { path: string; textY: number; fontSize: number }> = {
  d4: { path: 'M12 2.5 L22 20.5 L2 20.5 Z', textY: 17.8, fontSize: 10 },
  d6: { path: 'M5.5 3 H18.5 A2.5 2.5 0 0 1 21 5.5 V18.5 A2.5 2.5 0 0 1 18.5 21 H5.5 A2.5 2.5 0 0 1 3 18.5 V5.5 A2.5 2.5 0 0 1 5.5 3 Z', textY: 16, fontSize: 11 },
  d8: { path: 'M12 2 L21.5 12 L12 22 L2.5 12 Z', textY: 15.8, fontSize: 10.5 },
  d10: { path: 'M12 2 L21.5 10.5 L12 22 L2.5 10.5 Z', textY: 14.8, fontSize: 8.8 },
  d12: { path: 'M12 2.2 L21.4 9 L17.8 20.2 L6.2 20.2 L2.6 9 Z', textY: 15.8, fontSize: 9 },
  d20: { path: 'M12 2 L20.7 7 L20.7 17 L12 22 L3.3 17 L3.3 7 Z', textY: 15.5, fontSize: 8.5 },
};

export default function DieIcon({ die, class: className }: DieIconProps) {
  const key = die.toLowerCase();
  const shape = SHAPES[key] ?? SHAPES.d6!;
  const numeral = key.replace(/^d/i, '');
  return (
    <svg
      class={className ? `icon icon--die ${className}` : 'icon icon--die'}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d={shape.path} stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" />
      <text
        x="12"
        y={shape.textY}
        text-anchor="middle"
        fill="currentColor"
        font-size={shape.fontSize}
        font-weight="700"
        font-family="inherit"
      >
        {numeral}
      </text>
    </svg>
  );
}
