// Interactive level-1–20 progression explorer for a class page (docs/site/detail.md#detail-page).
// Hides the static 1–20 fallback table on mount, restores it for browser printing, and updates
// a polite live region as the level slider moves or a subclass card toggles on the timeline.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ClassProgressionLabels, ProgressionLevel, ProgressionSubclass } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import Button from '#site/components/shared/Button.tsx';
import Slider from '#site/components/shared/Slider.tsx';
import Tag from '#site/components/shared/Tag.tsx';
import './class-progression.css';

export interface ClassProgressionProps {
  id: string;
  classId?: string;
  levels: ProgressionLevel[];
  labels: ClassProgressionLabels;
  subclasses?: ProgressionSubclass[];
  subclassesHref?: string;
  initialLevel?: number;
  initialSubclassId?: string | null;
  /** Levels marked above the slider's track, each with a short label (a character's level and name); none on a class page. */
  markers?: { level: number; label: string }[];
  /** Set in tests: render as mounted without waiting for the mount effect. */
  ready?: boolean;
}

const TICKS = [1, 5, 10, 15, 20];

export default function ClassProgression({
  id,
  classId,
  levels,
  labels,
  subclasses = [],
  subclassesHref,
  initialLevel = 1,
  initialSubclassId = null,
  markers = [],
  ready = false,
}: ClassProgressionProps) {
  const [mounted, setMounted] = useState(ready);
  const [level, setLevel] = useState(initialLevel);
  const [selectedSubclassId, setSelectedSubclassId] = useState<string | null>(initialSubclassId);
  const root = useRef<HTMLDivElement>(null);
  const resolvedClassId = classId ?? id.replace(/^class-progression-/, '');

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
    const activeButton = document.querySelector<HTMLElement>(`[data-subclass-toggle][data-class-id="${resolvedClassId}"][aria-pressed="true"]`);
    if (activeButton?.dataset.subclassToggle) {
      setSelectedSubclassId(activeButton.dataset.subclassToggle);
    }
    const onSubclassChange = (event: Event) => {
      const detail = (event as CustomEvent<{ classId?: string; subclassId: string | null }>).detail;
      if (!detail) return;
      if (detail.classId !== undefined && detail.classId !== resolvedClassId) return;
      setSelectedSubclassId(detail.subclassId);
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    window.addEventListener('class-subclass-change', onSubclassChange);
    return () => {
      if (fallback) fallback.hidden = false;
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      window.removeEventListener('class-subclass-change', onSubclassChange);
    };
  }, [resolvedClassId]);

  if (!mounted) {
    return <div class="class-progression__mount" ref={root} />;
  }

  const current = levels.find((l) => l.level === level) ?? levels[0];
  if (!current) {
    return <div class="class-progression__mount" ref={root} />;
  }

  const selectedSubclass = selectedSubclassId ? subclasses.find((s) => s.id === selectedSubclassId) : undefined;
  const subclassFeatures = selectedSubclass?.featuresByLevel.find((g) => g.level === current.level)?.features ?? [];
  const showGenericSubclass = current.subclass && subclassFeatures.length === 0;
  const seenEarlier = new Set(current.earlier.map((e) => e.id));
  const earlierSubclassFeatures = selectedSubclass
    ? selectedSubclass.featuresByLevel
        .filter((g) => g.level < current.level)
        .flatMap((g) => g.features)
        .filter((f) => {
          if (seenEarlier.has(f.id)) return false;
          seenEarlier.add(f.id);
          return true;
        })
    : [];
  const earlierItems = [...current.earlier, ...earlierSubclassFeatures];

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
          markers={markers.map((m) => ({ value: m.level, label: m.label }))}
          onChange={setLevel}
        />
        {markers.map((marker) => (
          <Button
            key={marker.level}
            class="class-progression__return"
            variant="link"
            aria-disabled={marker.level === current.level}
            onClick={() => setLevel(marker.level)}
          >
            Return to {marker.label} · {levels.find((item) => item.level === marker.level)?.levelLabel}
          </Button>
        ))}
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
            {subclassFeatures.map((feature) => (
              <p key={feature.id} class="class-progression__feature class-progression__feature--subclass">
                <Tag variant="badge" class="tag--subclass class-progression__subclass-tag">{selectedSubclass!.name}</Tag>{' '}
                <strong>
                  <em>
                    <a href={feature.href}>{feature.name}</a>
                  </em>
                </strong>
              </p>
            ))}
            {showGenericSubclass && (
              <p class="class-progression__feature">
                <strong>
                  <em>{subclassesHref ? <a href={subclassesHref}>{labels.subclassFeature}</a> : labels.subclassFeature}.</em>
                </strong>
              </p>
            )}
            {current.features.length === 0 && subclassFeatures.length === 0 && !showGenericSubclass && (
              <p class="class-progression__empty">{labels.empty}</p>
            )}
          </div>

          {earlierItems.length > 0 && (
            <div class="class-progression__earlier">
              <span class="class-progression__earlier-label">{labels.earlier}</span>
              {earlierItems.map((item, i) => (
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
