// The features of a class or a subclass on its sheet (docs/site/create.md#the-subclass-form): each a class-feature component headed by
// its levels, in level order, and edited in a `FeatureCard`.
import type { ComponentChildren } from 'preact';
import { featureHeading } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { firstLevel } from '#site/lib/create/components.ts';
import { featureLabel, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import EntryList from './EntryList.tsx';
import FeatureCard, { featureControls } from './FeatureCard.tsx';
import PrintedText from './PrintedText.tsx';

export interface FeatureListProps {
  features: readonly ClassFeatureDraft[];
  onChange: (next: ClassFeatureDraft[]) => void;
  /** A new blank feature, at the level the sheet gives it. */
  create: () => ClassFeatureDraft;
  /** The levels a feature may be gained at; any level when not given. */
  allowed?: readonly number[];
  /** More adds, before the list's own, such as the features every class gains. */
  after?: ComponentChildren;
}

export default function FeatureList({ features, onChange, create, allowed, after }: FeatureListProps) {
  return (
    <EntryList
      path="features"
      label="Features"
      noun="feature"
      items={features}
      onChange={onChange}
      create={create}
      order={(feature) => firstLevel(feature.stats)}
      controls={(index) => featureControls(`features.${index}`, features[index], index)}
      summary={(feature, index) => {
        const name = featureLabel(feature, index);
        return (
          <div class="page-feature">
            <p>
              <strong class="page-feature__heading">{firstLevel(feature.stats) === undefined ? name : featureHeading(name, feature.stats)}</strong>
            </p>
            {feature.stats.text ? <PrintedText text={feature.stats.text} /> : <p class="page-placeholder">Describe this feature…</p>}
          </div>
        );
      }}
      render={(feature, index, update) => <FeatureCard path={`features.${index}`} feature={feature} {...(allowed && { allowed })} onChange={update} />}
      {...(after !== undefined && { after })}
    />
  );
}
