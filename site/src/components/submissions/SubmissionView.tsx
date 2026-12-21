// The submission view (docs/site/user-library.md#reading-a-submission): a drawer from the right (a sheet from the bottom on
// a phone) that renders a submission's snapshot through its type's own stat block, read-only. **Changes since** marks the
// lines that differ from the previous version, or for an update from the live entry, with the create page's compare
// helpers. The moderators' queue passes its decisions as the foot, and the collision it found.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { RulesetModule } from '#rulesets/module.ts';
import { differingPaths, linesOf, markDiffering } from '#site/lib/create/compare.ts';
import { loadLookups } from '#site/lib/create/lookups.ts';
import type { PreviewTarget } from '#site/lib/create/preview-target.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import { previousVersion } from '#site/lib/submissions/view.ts';
import type { FormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import StatBlockView from '../templates/StatBlockView.tsx';
import Button from '../shared/Button.tsx';
import { Toggle } from '../shared/Controls.tsx';
import Dialog from '../shared/Dialog.tsx';
import './submissions.css';

const rulesetModules = import.meta.glob<{ ruleset: RulesetModule }>('@library/rulesets/*/index.ts');
const formModules = import.meta.glob<{ forms: Record<string, FormModule> }>('../../rulesets/*/forms/index.ts');
const find = <T,>(globbed: Record<string, T>, ruleset: string, tail: string): T | undefined => Object.entries(globbed).find(([path]) => path.includes(`/${ruleset}/${tail}`))?.[1];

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
  /** Every submission, for the previous version Changes since compares with. */
  submissions?: readonly Submission[];
  onClose: () => void;
  registry?: Registry;
  /** The fixed foot, such as the moderators' Approve, Comment, and Reject. */
  foot?: ComponentChildren;
  /** A warning above the snapshot, such as the collision the queue found. */
  notice?: ComponentChildren;
}

/** "Review mode · v2 by @pip". */
export const viewTitle = (s: Pick<Submission, 'version' | 'ownerUsername'>): string => `Review mode · v${s.version} by @${s.ownerUsername}`;

interface Loaded {
  ruleset: string;
  module: RulesetModule;
  lookups: Lookups;
  forms: Record<string, FormModule>;
}

/** What Changes since compares with: the previous version's snapshot, or the live entry. */
type Other = { state: 'none' } | { state: 'loading' } | { state: 'failed' } | { state: 'ready'; entry: Entry; label: string };

/** A differing line's name: its form section's label, each once, in order. */
export const changedNames = (paths: Iterable<string>, sections: readonly { id: string; label: string }[]): string[] => {
  const labels = new Map(sections.map((s) => [s.id, s.label]));
  return [...new Set([...paths].map((path) => labels.get(path.split('.')[0]!) ?? path.split('.')[0]!))];
};

export default function SubmissionView({ base, submission, submissions = [], onClose, registry = registryJson as unknown as Registry, foot, notice }: SubmissionViewProps) {
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [other, setOther] = useState<Other>({ state: 'none' });
  const [changed, setChanged] = useState<string[]>();
  const shownRef = useRef<HTMLDivElement>(null);
  const otherRef = useRef<HTMLDivElement>(null);
  const ruleset = submission?.ruleset;
  const config = submission ? registry[submission.ruleset]?.types[submission.type] : undefined;
  const form = loaded && typeof config?.form === 'string' ? loaded.forms[config.form] : undefined;
  const previous = submission ? previousVersion(submission, submissions) : undefined;
  const live = submission?.kind === 'update' || submission?.kind === 'unpublish';
  const comparable = submission !== undefined && submission.kind !== 'unpublish' && (submission.kind === 'update' || previous !== undefined);

  useEffect(() => {
    if (!ruleset || loaded?.ruleset === ruleset) return;
    const loadModule = find(rulesetModules, ruleset, 'index.ts');
    if (!loadModule) return setFailed(true);
    const loadForms = find(formModules, ruleset, 'forms/index.ts');
    Promise.all([loadModule(), loadLookups(base, ruleset), loadForms ? loadForms().then((f) => f.forms) : Promise.resolve({})])
      .then(([file, lookups, forms]) => setLoaded({ ruleset, module: file.ruleset, lookups, forms }))
      .catch(() => setFailed(true));
  }, [ruleset, base]);

  // A new submission starts with Changes since off; the live entry loads for an update or an unpublish.
  useEffect(() => {
    setComparing(false);
    setChanged(undefined);
    if (!submission) return setOther({ state: 'none' });
    if (!live) return setOther(previous ? { state: 'ready', entry: previous.entry.entry, label: `v${previous.version}` } : { state: 'none' });
    setOther({ state: 'loading' });
    fetchFresh(`${base}data/${submission.ruleset}/${submission.type}/${submission.entryId}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<Entry>) : Promise.reject(new Error('no live entry'))))
      .then((entry) => setOther({ state: 'ready', entry, label: 'the live entry' }))
      .catch(() => setOther({ state: 'failed' }));
  }, [submission?.id]);

  // Marks the lines that differ once both sides have rendered, and names them.
  useEffect(() => {
    const shown = shownRef.current;
    const against = otherRef.current;
    if (!shown) return;
    if (!comparing || !against || other.state !== 'ready') {
      markDiffering(shown, new Set());
      return setChanged(undefined);
    }
    const paths = differingPaths(linesOf(shown), linesOf(against));
    markDiffering(shown, paths);
    setChanged(changedNames(paths, form?.sections ?? []));
  }, [comparing, other, loaded, submission?.id]);

  const template = config ? (templateFor(config.template) as StatBlockName) : undefined;
  const render = (entry: Entry) => {
    if (!loaded || !template) return null;
    let derived: Record<string, unknown> = {};
    try {
      derived = loaded.module.derive(entry.type, entry.stats) as Record<string, unknown>;
    } catch {
      // A snapshot the module can't derive still shows what it can.
    }
    let target: Omit<PreviewTarget, 'active'> | undefined;
    try {
      target = form?.target?.(entry);
    } catch {
      target = undefined;
    }
    return <StatBlockView template={template} entry={entry} derived={derived} refs={{ names: new Map(), ruleset: entry.ruleset }} lookups={loaded.lookups} module={loaded.module} {...(target && { target: target as PreviewTarget })} />;
  };

  const titleId = 'submission-view-title';
  const unpublish = submission?.kind === 'unpublish';
  const shownEntry = unpublish && other.state === 'ready' ? other.entry : submission?.entry.entry;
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
      foot={foot}
    >
      {submission && (
        <div class="submission-view__body">
          {notice}
          {unpublish && <p class="submission-view__note">Leaves the Library in the next release</p>}
          {comparable && (
            <div class="submission-view__compare">
              <Toggle checked={comparing} onChange={other.state === 'ready' ? setComparing : undefined}>
                Changes since
              </Toggle>
              {other.state === 'failed' && <span class="meta">The live entry couldn't be loaded</span>}
              {comparing && other.state === 'ready' && changed !== undefined && (
                <span class="meta" role="status">
                  {changed.length === 0 ? `No changes since ${other.label}` : `Changes since ${other.label}: ${changed.join(', ')}`}
                </span>
              )}
            </div>
          )}
          {failed ? (
            <p class="meta">This submission can't be shown here.</p>
          ) : !loaded || (unpublish && other.state === 'loading') ? (
            <p class="meta">Loading…</p>
          ) : (
            <>
              <div ref={shownRef} class="submission-view__entry">
                {shownEntry && render(shownEntry)}
              </div>
              {comparing && other.state === 'ready' && (
                <div ref={otherRef} hidden>
                  {render(other.entry)}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
