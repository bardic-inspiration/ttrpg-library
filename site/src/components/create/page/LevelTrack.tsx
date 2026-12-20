// A class's 20-level track on a page form (docs/site/create.md#the-subclass-form), tinted with the subclass page's track
// tokens: a cell with a feature is a button that opens that feature's card, and a cell marked `stray` holds a feature at
// a level the track doesn't give one (the problem says why). Labels under the cells name the features at each marked level.
// On the class form (docs/site/create.md#the-class-form) each cell is a toggle (`pressed`), and a dot marks the levels
// that hold class features (`marked`).
import Button from '#site/components/shared/Button.tsx';

export interface LevelTrackCell {
  level: number;
  kind: 'subclass' | 'class' | 'neutral';
  /** What the cell reads as, when its number is short for more. */
  label?: string;
  /** A feature sits at a level the track doesn't mark for one. */
  stray?: boolean;
  /** A level that holds a feature of another kind, drawn as a dot (the class's own features on its subclass track). */
  marked?: boolean;
  /** The cell is a toggle, pressed or not; `onSelect` flips it. */
  pressed?: boolean;
  /** Opens the feature at this level, or flips a toggle cell. */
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
  /** Control path for problem-link focus, which lands on its first cell. */
  path?: string;
}

export default function LevelTrack({ title, cells, labels = [], path }: LevelTrackProps) {
  return (
    <div class="page-level-track" role="group" aria-label={title} data-control-path={path}>
      <p class="page-level-track__title">{title}</p>
      <div class="page-level-track__scroll">
        <div class="page-level-track__cells">
          {cells.map((cell) => {
            const className = [
              'page-level-track__cell',
              `page-level-track__cell--${cell.kind}`,
              cell.stray && 'page-level-track__cell--stray',
              cell.marked && 'page-level-track__cell--marked',
            ]
              .filter(Boolean)
              .join(' ');
            return cell.onSelect ? (
              <Button
                key={cell.level}
                variant="ghost"
                class={className}
                aria-label={cell.label}
                title={cell.label}
                {...(cell.pressed !== undefined && { 'aria-pressed': cell.pressed })}
                onClick={cell.onSelect}
              >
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
