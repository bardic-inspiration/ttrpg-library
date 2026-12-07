// Interactive level-1–20 progression explorer for a class page (docs/site.md#detail-page).
// Hides the static 1–20 fallback table on mount, restores it for browser printing, and updates
// a polite live region as the level slider moves.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ClassProgressionLabels, ProgressionLevel } from '../../../lib/class.ts';
import Slider from '../../shared/Slider.tsx';
import './class-progression.css';

export interface ClassProgressionProps {
  id: string;
  levels: ProgressionLevel[];
  labels: ClassProgressionLabels;
  subclassesHref?: string;
  initialLevel?: number;
  /** Set in tests: render as mounted without waiting for the mount effect. */
  ready?: boolean;
}

const TICKS = [1, 5, 10, 15, 20];

export default function ClassProgression({
  id,
  levels,
  labels,
  subclassesHref,
  initialLevel = 1,
  ready = false,
}: ClassProgressionProps) {
  const [mounted, setMounted] = useState(ready);
  const [level, setLevel] = useState(initialLevel);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    const section = root.current?.closest('.class-progression');
    const fallback = section?.querySelector<HTMLElement>('[data-progression-fallback]') ?? null;
    if (fallback) fallback.hidden = true;
    const onBeforePrint = () => {
      if (fallback) fallback.hidden = false;
    };
    const onAfterPrint = () => {
      if (fallback) fallback.hidden = true;
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      if (fallback) fallback.hidden = false;
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  if (!mounted) {
    return <div class="class-progression__mount" ref={root} />;
  }

  const current = levels.find((l) => l.level === level) ?? levels[0];
  if (!current) {
    return <div class="class-progression__mount" ref={root} />;
  }

  return (
    <div class="class-progression__mount" ref={root}>
      <div class="class-progression__interactive">
        <Slider
          id={id}
          label={labels.sliderLabel}
          min={1}
          max={20}
          step={1}
          value={current.level}
          ticks={TICKS}
          valueText={current.levelLabel}
          onChange={setLevel}
        />
        <div class="class-progression__panel" aria-live="polite">
          <div class="class-progression__stats">
            <p class="class-progression__level">{current.levelLabel}</p>
            <div class="class-progression__numbers">
              <span>
                {labels.pb} <strong>{current.pb}</strong>
              </span>
              {current.columns.map((col) => (
                <span key={col.name}>
                  {col.name} <strong>{col.value}</strong>
                </span>
              ))}
              {current.cantrips !== undefined && (
                <span>
                  {labels.cantrips} <strong>{current.cantrips}</strong>
                </span>
              )}
              {current.prepared !== undefined && (
                <span>
                  {labels.prepared} <strong>{current.prepared}</strong>
                </span>
              )}
              {current.spellSlotsText && (
                <span>
                  {labels.spellSlots} <strong>{current.spellSlotsText}</strong>
                </span>
              )}
              {current.pactSlotsText && (
                <span>
                  {labels.pactSlots} <strong>{current.pactSlotsText}</strong>
                </span>
              )}
            </div>
          </div>

          <div class="class-progression__features">
            {current.features.map((feature) => (
              <p key={feature.id} class="class-progression__feature">
                <strong>
                  <em>
                    <a href={feature.href}>{feature.name}</a>.
                  </em>
                </strong>{' '}
                <span dangerouslySetInnerHTML={{ __html: feature.summaryHtml }} />
              </p>
            ))}
            {current.subclass && (
              <p class="class-progression__feature">
                <strong>
                  <em>{subclassesHref ? <a href={subclassesHref}>{labels.subclassFeature}</a> : labels.subclassFeature}.</em>
                </strong>
              </p>
            )}
            {current.features.length === 0 && !current.subclass && <p class="class-progression__empty">{labels.empty}</p>}
          </div>

          {current.earlier.length > 0 && (
            <div class="class-progression__earlier">
              <span class="class-progression__earlier-label">{labels.earlier}</span>
              {current.earlier.map((item, i) => (
                <span key={item.id}>
                  {i > 0 && ', '}
                  <a href={item.href}>{item.name}</a>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
