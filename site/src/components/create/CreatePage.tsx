// The create page (docs/site/create.md#the-create-page): a header with the draft's name, its problems, Save, Download, and
// Copy JSON; a section rail; the form column; and the live preview, the detail page's own stat block rendered from the
// draft. On a phone a Form | Preview bar picks which shows. The form module, the check bundle, the lookups, and the
// library's names load here, so only the create pages carry them.
import { Component, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Issue } from '#lib/check/index.ts';
import { contextFromBundle, type CheckBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import type { RulesetModule } from '#rulesets/module.ts';
import registryJson from '@library/config/types.json';
import { downloadFile } from '#site/exporters/io.ts';
import { loadLookups } from '#site/lib/create/lookups.ts';
import { deleteDraft, listDrafts, loadDraft, saveDraft } from '#site/lib/create/drafts.ts';
import { AUTHOR_STORAGE_KEY, entryJson, metaFor } from '#site/lib/create/meta.ts';
import { draftProblems, roundTripLoss } from '#site/lib/create/problems.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { loadLibrary } from '#site/lib/data/library-view.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import type { Draft, FormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import { Segmented } from '#site/components/shared/Controls.tsx';
import './create.css';

const rulesetModules = import.meta.glob<{ ruleset: RulesetModule }>('@library/rulesets/*/index.ts');
const formModules = import.meta.glob<{ forms: Record<string, FormModule> }>('../../rulesets/*/forms/index.ts');
const find = <T,>(globbed: Record<string, T>, ruleset: string, tail: string): T | undefined => Object.entries(globbed).find(([path]) => path.includes(`/${ruleset}/${tail}`))?.[1];

export interface CreatePageProps {
  base: string;
  ruleset: string;
  type: string;
  /** The registry's `form` key. */
  form: string;
  /** The registry's `template` for the type. */
  template: StatBlockName;
  label: string;
}

interface Loaded {
  module: RulesetModule;
  form: FormModule;
  lookups: Lookups;
  bundle: CheckBundle;
  records: { ruleset: string; type: string; id: string; name: string }[];
}

interface Open {
  draft: Draft;
  /** The id and creation date a draft keeps once opened from a copy or a save. */
  saved?: { id: string; createdAt: string };
  /** The library entry the draft was opened from, whose loss the form must not cause. */
  original?: Entry;
}

const today = () => new Date().toISOString().slice(0, 10);
const readAuthor = (): string => {
  try {
    return window.localStorage.getItem(AUTHOR_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
};

/** A preview that can't render the draft says so, instead of taking the page down. */
class PreviewBoundary extends Component<{ children: ComponentChildren }, { failed: boolean }> {
  state = { failed: false };
  componentDidCatch() {
    this.setState({ failed: true });
  }
  render() {
    return this.state.failed ? <p class="create-preview__failed">The preview can't show this draft yet. Check its problems.</p> : this.props.children;
  }
}

async function openFrom(loaded: Loaded, props: CreatePageProps): Promise<Open | undefined> {
  const params = new URLSearchParams(window.location.search);
  const draftKey = params.get('draft');
  if (draftKey) {
    const saved = loadDraft(draftKey);
    if (saved) return { draft: loaded.form.toDraft(saved.entry), saved: { id: saved.entry.id, createdAt: saved.entry.meta.createdAt } };
  }
  const from = params.get('from');
  if (from) {
    const response = await fetchFresh(`${props.base}data/${props.ruleset}/${props.type}/${from}.json`);
    if (response.ok) {
      const original = (await response.json()) as Entry;
      return { draft: loaded.form.toDraft(original), saved: { id: `${original.id}-copy`, createdAt: today() }, original };
    }
  }
  return undefined;
}

export default function CreatePage(props: CreatePageProps) {
  const { base, ruleset, type, template, label } = props;
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Open>();
  const [author, setAuthor] = useState(readAuthor);
  const [pane, setPane] = useState<'form' | 'preview'>('form');
  const [dialog, setDialog] = useState(false);
  const [menu, setMenu] = useState(false);
  const [, bump] = useState(0);

  useEffect(() => {
    (async () => {
      const [moduleFile, formFile, lookups, bundleResponse, records] = await Promise.all([
        find(rulesetModules, ruleset, 'index.ts')!(),
        find(formModules, ruleset, 'forms/index.ts')!(),
        loadLookups(base, ruleset),
        fetchFresh(`${base}data/${ruleset}/check.json`),
        loadLibrary(base),
      ]);
      if (!bundleResponse.ok) throw new Error('check bundle unavailable');
      const next: Loaded = {
        module: moduleFile.ruleset,
        form: formFile.forms[props.form]!,
        lookups,
        bundle: (await bundleResponse.json()) as CheckBundle,
        records,
      };
      setLoaded(next);
      setOpen((await openFrom(next, props)) ?? { draft: next.form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} } });
    })().catch(() => setFailed(true));
  }, [base, ruleset, type]);

  const entry = useMemo(
    () => (loaded && open ? loaded.form.toEntry(open.draft, metaFor({ ruleset, type, name: open.draft.name, author, ...(open.saved && { saved: open.saved }) })) : undefined),
    [loaded, open, author],
  );
  const loss = useMemo(() => (loaded && open?.original ? roundTripLoss(open.original, loaded.form) : []), [loaded, open?.original]);
  const problems: Issue[] = useMemo(() => {
    if (!loaded || !entry) return [];
    const names = new Set(loaded.records.filter((r) => r.ruleset === ruleset && r.type === type && r.id !== entry.id).map((r) => r.name));
    return draftProblems(entry, contextFromBundle(loaded.bundle, loaded.module, registryJson as unknown as Registry, names), loss);
  }, [loaded, entry, loss]);

  if (failed) return <p class="create-page__status">The create page couldn't load. Reload to try again.</p>;
  if (!loaded || !open || !entry) return <p class="create-page__status">Loading the {label.toLowerCase()} form…</p>;

  const { form } = loaded;
  const change = (draft: Draft) => setOpen({ ...open, draft });
  const derived = (() => {
    try {
      return loaded.module.derive(type, entry.stats) as Record<string, unknown>;
    } catch {
      return {};
    }
  })();
  const names = new Map(loaded.records.map((r) => [`${r.type}/${r.id}`, r.name]));

  const save = () => {
    const key = saveDraft(entry);
    setOpen({ ...open, saved: { id: entry.id, createdAt: entry.meta.createdAt } });
    showToast(`Saved ${key.split('/').pop()}`);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(entryJson(entry));
      showToast('JSON copied');
    } catch {
      showToast("Copying isn't allowed here");
    }
  };
  const setAuthorText = (value: string) => {
    setAuthor(value);
    try {
      window.localStorage.setItem(AUTHOR_STORAGE_KEY, value);
    } catch {
      // Storage is blocked: the author lasts only for the page.
    }
  };
  const drafts = listDrafts(ruleset, type);

  return (
    <div class="create-page" data-type={type} data-pane={pane}>
      <header class="create-header">
        <h1 class="create-header__name">{open.draft.name || `New ${label.toLowerCase()}`}</h1>
        <Button variant="link" class="create-header__problems" onClick={() => setDialog(true)} count={problems.length}>
          {problems.length === 0 ? 'No problems' : 'Problems'}
        </Button>
        <div class="create-header__actions">
          <Button variant="primary" onClick={save}>Save</Button>
          <Button onClick={() => downloadFile({ name: `${entry.id}.json`, type: 'application/json', data: entryJson(entry) })}>Download</Button>
          <Button onClick={copy}>Copy JSON</Button>
          <Button onClick={() => setMenu(!menu)}>Drafts</Button>
        </div>
        {menu && (
          <ul class="create-drafts" aria-label="Saved drafts">
            {drafts.length === 0 && <li>No saved drafts</li>}
            {drafts.map((saved) => (
              <li key={saved.key}>
                <a href={`?draft=${encodeURIComponent(saved.key)}`}>{saved.entry.name || saved.entry.id}</a>
                <Button variant="ghost" onClick={() => { deleteDraft(saved.key); bump((n) => n + 1); }}>Delete</Button>
              </li>
            ))}
          </ul>
        )}
      </header>
      <div class="create-bar">
        <Segmented
          label="Show"
          value={pane}
          onChange={setPane}
          options={[{ value: 'form', children: 'Form' }, { value: 'preview', children: 'Preview' }]}
        />
      </div>
      <nav class="create-rail" aria-label="Sections">
        {form.sections.map((section) => (
          <a key={section.id} href={`#create-${section.id}`}>{section.label}</a>
        ))}
      </nav>
      <div class="create-form">
        <label class="create-field">
          <span class="create-field__label">Author</span>
          <input type="text" value={author} onInput={(event) => setAuthorText(event.currentTarget.value)} />
        </label>
        <form.Form draft={open.draft} onChange={change} derived={derived} library={loaded.records.filter((r) => r.ruleset === ruleset)} />
      </div>
      <div class="create-preview">
        <PreviewBoundary key={JSON.stringify(entry)}>
          <StatBlockView template={template} entry={entry} derived={derived} refs={{ names, ruleset }} lookups={loaded.lookups} module={loaded.module} />
        </PreviewBoundary>
      </div>
      <Dialog id="create-problems" label="Problems" open={dialog} onClose={() => setDialog(false)}>
        <h2>Problems</h2>
        {problems.length === 0 ? <p>None. The entry is valid and the form loses nothing from it.</p> : (
          <ul class="create-problems">
            {problems.map((issue, i) => (
              <li key={i} data-level={issue.level}>{issue.message}</li>
            ))}
          </ul>
        )}
        <pre class="create-json">{entryJson(entry)}</pre>
        <Button onClick={() => setDialog(false)}>Close</Button>
      </Dialog>
    </div>
  );
}
