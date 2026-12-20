// The submission view (docs/site/user-library.md#the-submission-view): a drawer from the right (a sheet from the bottom on
// a phone) that renders a submission's snapshot through its type's own stat block, read-only. Authors open it from View
// submitted version; the moderators' queue adds its actions under the head.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { RulesetModule } from '#rulesets/module.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import { loadLookups } from '#site/lib/create/lookups.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import StatBlockView from '../templates/StatBlockView.tsx';
import Button from '../shared/Button.tsx';
import Dialog from '../shared/Dialog.tsx';
import './submissions.css';

const rulesetModules = import.meta.glob<{ ruleset: RulesetModule }>('@library/rulesets/*/index.ts');
const moduleFor = (ruleset: string) => Object.entries(rulesetModules).find(([path]) => path.includes(`/${ruleset}/index.ts`))?.[1];

/** The frame's breakpoint: below it the view rises from the bottom. */
const PHONE = '(width < 56rem)';
const isPhone = (): boolean => {
  try {
    return window.matchMedia(PHONE).matches;
  } catch {
    return false;
  }
};

export interface SubmissionViewProps {
  /** Site base URL ending in `/`. */
  base: string;
  /** The submission to show; the drawer is closed without one. */
  submission: Submission | undefined;
  onClose: () => void;
  registry?: Registry;
  /** Controls under the head, such as the moderators' Approve, Comment, and Reject. */
  actions?: ComponentChildren;
  /** What shows instead of the snapshot, such as Changes since; given the stat block renderer. */
  body?: (render: (entry: Entry) => ComponentChildren) => ComponentChildren;
}

/** "Review mode · v2 by @pip". */
export const viewTitle = (s: Pick<Submission, 'version' | 'ownerUsername'>): string => `Review mode · v${s.version} by @${s.ownerUsername}`;

export default function SubmissionView({ base, submission, onClose, registry = registryJson as unknown as Registry, actions, body }: SubmissionViewProps) {
  const [loaded, setLoaded] = useState<{ ruleset: string; module: RulesetModule; lookups: Lookups }>();
  const [failed, setFailed] = useState(false);
  const ruleset = submission?.ruleset;
  useEffect(() => {
    if (!ruleset || loaded?.ruleset === ruleset) return;
    const load = moduleFor(ruleset);
    if (!load) return setFailed(true);
    Promise.all([load(), loadLookups(base, ruleset)])
      .then(([file, lookups]) => setLoaded({ ruleset, module: file.ruleset, lookups }))
      .catch(() => setFailed(true));
  }, [ruleset, base]);

  const template = submission ? (templateFor(registry[submission.ruleset]?.types[submission.type]?.template) as StatBlockName) : undefined;
  const render = (entry: Entry) => {
    if (!loaded || !template) return null;
    let derived: Record<string, unknown> = {};
    try {
      derived = loaded.module.derive(entry.type, entry.stats) as Record<string, unknown>;
    } catch {
      // A snapshot the module can't derive still shows what it can.
    }
    return <StatBlockView template={template} entry={entry} derived={derived} refs={{ names: new Map(), ruleset: entry.ruleset }} lookups={loaded.lookups} module={loaded.module} />;
  };
  const titleId = 'submission-view-title';
  return (
    <Dialog
      id="submission-view"
      class="submission-view"
      placement={isPhone() ? 'bottom' : 'right'}
      labelledBy={titleId}
      open={submission !== undefined}
      onClose={onClose}
      head={
        <div class="submission-view__head">
          <h2 id={titleId}>{submission ? viewTitle(submission) : ''}</h2>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      {submission && (
        <div class="submission-view__body">
          {actions}
          {failed ? (
            <p class="meta">This submission can't be shown here.</p>
          ) : !loaded ? (
            <p class="meta">Loading…</p>
          ) : body ? (
            body(render)
          ) : (
            render(submission.entry.entry)
          )}
        </div>
      )}
    </Dialog>
  );
}
