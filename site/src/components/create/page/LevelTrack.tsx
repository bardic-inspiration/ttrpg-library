// A class's 20-level track on a page form (docs/site/create.md#the-subclass-form), tinted with the subclass page's track
// tokens: a cell with a feature is a button that opens that feature's card, and a cell marked `stray` holds a feature at
// a level the track doesn't give one (the problem says why). Labels under the cells name the features at each marked level.
import Button from '#site/components/shared/Button.tsx';

export interface LevelTrackCell {
  level: number;
  kind: 'subclass' | 'class' | 'neutral';
  /** What the cell reads as, when its number is short for more. */
  label?: string;
  /** A feature sits at a level the track doesn't mark for one. */
  stray?: boolean;
  /** Opens the feature at this level. */
  onSelect?: () => void;
}

export interface LevelTrackLabel {
  text: string;
  /** 1-based grid column start, inclusive. */
  start: number;
  /** 1-based grid column end, exclusive. */
  end: number;
  alignEnd?: boolean;
}

export interface LevelTrackProps {
  title: string;
  cells: readonly LevelTrackCell[];
  labels?: readonly LevelTrackLabel[];
}

export default function LevelTrack({ title, cells, labels = [] }: LevelTrackProps) {
  return (
    <div class="page-level-track" role="group" aria-label={title}>
      <p class="page-level-track__title">{title}</p>
      <div class="page-level-track__scroll">
        <div class="page-level-track__cells">
          {cells.map((cell) => {
            const className = ['page-level-track__cell', `page-level-track__cell--${cell.kind}`, cell.stray && 'page-level-track__cell--stray']
              .filter(Boolean)
              .join(' ');
            return cell.onSelect ? (
              <Button key={cell.level} variant="ghost" class={className} aria-label={cell.label} title={cell.label} onClick={cell.onSelect}>
                {cell.level}
              </Button>
            ) : (
              <span key={cell.level} class={className} title={cell.label}>
                {cell.level}
              </span>
            );
          })}
        </div>
        {labels.length > 0 && (
          <div class="page-level-track__labels" aria-hidden="true">
            {labels.map((label) => (
              <span
                key={label.start}
                class={['page-level-track__label', label.alignEnd && 'page-level-track__label--end'].filter(Boolean).join(' ')}
                style={`grid-column: ${label.start} / ${label.end}`}
              >
                {label.text}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
