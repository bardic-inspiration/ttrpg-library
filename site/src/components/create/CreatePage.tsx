// The create page (docs/site/create.md#the-create-page): the hero, with Undo, Redo, Save, and More and what the draft still needs, over
// the form module's page form (the entry's sheet, edited in place, beside the margin). The form module, the check bundle,
// the lookups, and the library's names load here, so only the create pages carry them.
import { Component, type ComponentChildren } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Issue } from '#lib/check/index.ts';
import { contextFromBundle, type CheckBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import type { RulesetModule } from '#rulesets/module.ts';
import { objectRefs } from '#lib/refs.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { downloadFile } from '#site/exporters/io.ts';
import { loadLookupEntries } from '#site/lib/create/lookups.ts';
import { lookupsFrom, type LookupEntry } from '#site/lib/rules/lookups.ts';
import { termMatcher } from '#lib/text.ts';
import { srdNamesOf } from '#lib/check/names.ts';
import { CREATURE_TOKENS, mentionFinder, mentionTerms, pickRecords, refChoices, refNames, refTargetNames, textRefs } from '#site/lib/create/editor-support.ts';
import { snippetsFor, type Skeleton } from '#site/lib/create/skeletons.ts';
import { findRolls } from '#rulesets/dnd-5e-2024/hints.ts';
import { slotSpecs, spellHasArea } from '#site/lib/create/slots.ts';
import { firstProblems, nameRefs, problemText } from '#site/components/create/problem-text.ts';
import type { DerivedCreature as Derived, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { DerivedCreature, Tables } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext, type EditorEnv } from './editor-env.ts';
import { SuggestContext, type SuggestEnv } from './suggest-env.ts';
import Neighbours from './Neighbours.tsx';
import PartsList from './PartsList.tsx';
import type { ArmorRow } from '#rulesets/dnd-5e-2024/armor.ts';
import type { WeaponRow } from '#rulesets/dnd-5e-2024/weapons.ts';
import { balance, type Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { suggestionsFor, visibleChips, type Row } from '#site/lib/create/suggestions.ts';
import { isLocked, keepLocked, partsOf, remapLocks, takePart, takes, toggleLock, whyNot, type Part, type WhyNot } from '#site/lib/create/tools.ts';
import { rescale, type Rescaled } from '#site/lib/create/rescale.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import PartsBin from './PartsBin.tsx';
import { partsPurpose, whyNotText } from './part-reasons.ts';
import RescaleDialog from './RescaleDialog.tsx';
import { LockContext, type LockEnv } from './lock-env.ts';
import { autosaveDraft, deleteDraft, draftKey, forkDraft, freeId, groupForks, isSavedDraft, listDrafts, loadDraft, restoreDraft, saveDraft } from '#site/lib/create/drafts.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { USER_LIBRARY_RENAMED_EVENT } from '#site/lib/user-library/provider.ts';
import { watchDraftOwner, type DraftOwner } from '#site/lib/create/draft-owner.ts';
import { authorFor } from './AuthorField.tsx';
import { donorRows, startChoices, startFrom, type CreatureRow, type Profile, type Role } from '#site/lib/create/archetype.ts';
import CompareDialog, { type CompareOption } from './CompareDialog.tsx';
import ArchetypeDialog from './ArchetypeDialog.tsx';
import { AUTHOR_STORAGE_KEY, copyDraft, entryJson, metaFor } from '#site/lib/create/meta.ts';
import { assignIds, draftZip, partLabels } from '#site/lib/create/components.ts';
import { loadLinked } from '#site/lib/create/linked.ts';
import { draftPath, draftProblems, roundTripLoss } from '#site/lib/create/problems.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { loadLibrary } from '#site/lib/data/library-view.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import type { Draft, FormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import Button from '#site/components/shared/Button.tsx';
import Count from '#site/components/shared/Count.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import PageHero from '#site/components/shared/PageHero.tsx';
import UndoIcon from '#site/icons/Undo.tsx';
import RedoIcon from '#site/icons/Redo.tsx';
import Menu, { type MenuItem } from '#site/components/shared/Menu.tsx';
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from '#site/lib/create/history.ts';
import EntryWithParts from '#site/components/templates/EntryWithParts.tsx';
import { changesBetween } from '#site/lib/create/changes.ts';
import { currentSlot, type Slot } from '#site/lib/user-library/types.ts';
import { useUserLibrary } from '#site/lib/user-library/use-user-library.ts';
import { displayName } from '#site/lib/user-library/view.ts';
import Callout from '#site/components/shared/Callout.tsx';
import PageForm from './page/PageForm.tsx';
import './create.css';
import { formatCr } from '#lib/format.ts';

const rulesetModules = import.meta.glob<{ ruleset: RulesetModule; tables?: Tables }>('@library/rulesets/*/index.ts');
const skeletonFiles = import.meta.glob<{ default: Skeleton[] }>('@library/rulesets/*/skeletons.json');
// Each form module is its own file, `forms/<form key>.ts`, so a create page loads only its own type's form (P11).
const formModules = import.meta.glob<{ default: FormModule }>('../../rulesets/*/forms/*.ts');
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
  rules: LookupEntry[];
  tables: Tables | undefined;
  skeletons: Skeleton[];
  /** Each type's calibration rows, for the percentiles and neighbours. */
  calibration: Record<string, Row[]>;
  /** The armor a creature's AC can come from. */
  armor: ArmorRow[];
  /** The weapons a creature's attack can be made from. */
  weapons: WeaponRow[];
  /** The creature type profiles, for archetype starts. */
  profiles: Record<string, Profile>;
  bundle: CheckBundle;
  records: { ruleset: string; type: string; id: string; name: string }[];
  /** The build outputs a page module's `data` names, by file name (docs/site/create.md#form-modules). */
  data: Record<string, unknown>;
}

interface Open {
  draft: Draft;
  /** The id and creation date a draft keeps once opened from a copy or a save. */
  saved?: { id: string; createdAt: string };
  /** The user-library key the draft is kept under once it autosaves or saves; until then a save takes a free id. */
  key?: string;
  /** When the draft's record last changed, as this page read it. */
  changedAt?: string;
  /** The library entry the draft was opened from, whose loss the form must not cause. */
  original?: Entry;
  /** The library entry's components, when opened with `?from=` for a parent type. */
  originalComponents?: Entry[];
  /** The draft the library entry opened as, before any edit: a copy keeps the original's `source` while it is unchanged. */
  opened?: Draft;
}

function attachComponentDrafts(form: FormModule, draft: Draft, entries: readonly Entry[]): Draft {
  if (!form.components || form.components.length === 0) return draft;
  const components = Object.fromEntries(
    form.components.map((spec) => [spec.type, spec.toDraft(entries.filter((e) => e.type === spec.type))]),
  );
  return { ...draft, components };
}

/** The build outputs under `data/<ruleset>/` that `form` names, by file name; one that fails to load is left out. */
async function loadData(base: string, ruleset: string, form: FormModule): Promise<Record<string, unknown>> {
  const names = form.data ?? [];
  const files = await Promise.all(
    names.map(async (name): Promise<[string, unknown][]> => {
      try {
        const response = await fetchFresh(`${base}data/${ruleset}/${name}`);
        return response.ok ? [[name, await response.json()]] : [];
      } catch {
        return [];
      }
    }),
  );
  return Object.fromEntries(files.flat());
}

/** The calibration a type's suggestions read: its own rows, and for an item the spells' levels. */
const CALIBRATED: Record<string, string[]> = { creature: ['creature'], spell: ['spell'], item: ['item', 'spell'] };
interface CalibrationFile {
  rows: Row[];
  profiles?: Record<string, Profile>;
  armor?: ArmorRow[];
  weapons?: WeaponRow[];
}

async function loadCalibration(base: string, ruleset: string, type: string): Promise<{ rows: Record<string, Row[]>; profiles: Record<string, Profile>; armor: ArmorRow[]; weapons: WeaponRow[] }> {
  const files = await Promise.all(
    (CALIBRATED[type] ?? []).map(async (name): Promise<[string, CalibrationFile]> => {
      try {
        const response = await fetchFresh(`${base}data/${ruleset}/calibration/${name}.json`);
        return [name, response.ok ? ((await response.json()) as CalibrationFile) : { rows: [] }];
      } catch {
        return [name, { rows: [] }];
      }
    }),
  );
  const creature = files.find(([name]) => name === 'creature')?.[1];
  return { rows: Object.fromEntries(files.map(([name, file]) => [name, file.rows ?? []])), profiles: creature?.profiles ?? {}, armor: creature?.armor ?? [], weapons: creature?.weapons ?? [] };
}

/** The one-column layout's width, in the page's tokens (`--create-columns`). */
const PHONE = '(width <= 51.25rem)';
const isPhone = (): boolean => {
  try {
    return window.matchMedia(PHONE).matches;
  } catch {
    return false;
  }
};


const today = () => new Date().toISOString().slice(0, 10);
/** How long after the last edit the draft autosaves, in milliseconds. */
export const AUTOSAVE_MS = 2000;
/** How long the header says "Autosaved", in milliseconds. */
const AUTOSAVED_SHOWN_MS = 2000;
/** Puts the draft in the address, in place of what it was opened from, so a reload opens it. */
const showAddress = (key: string): void => {
  const url = new URL(window.location.href);
  url.searchParams.delete('from');
  url.searchParams.set('draft', key);
  window.history.replaceState(window.history.state, '', url);
};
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

/** A copy's components didn't load: opening it without them would save an incomplete copy. */
class PartsError extends Error {}

async function openFrom(loaded: Loaded, props: CreatePageProps): Promise<Open | undefined> {
  const params = new URLSearchParams(window.location.search);
  const draftKey = params.get('draft');
  if (draftKey) {
    const saved = loadDraft(draftKey);
    if (saved) {
      return {
        draft: attachComponentDrafts(loaded.form, loaded.form.toDraft(saved.entry), saved.components),
        saved: { id: saved.entry.id, createdAt: saved.entry.meta.createdAt },
        key: draftKey,
        changedAt: saved.updatedAt,
      };
    }
  }
  const from = params.get('from');
  if (from) {
    const response = await fetchFresh(`${props.base}data/${props.ruleset}/${props.type}/${from}.json`);
    if (response.ok) {
      const original = (await response.json()) as Entry;
      let originalComponents: Entry[] | undefined;
      // The build writes the file for a parent that lists parts, so only such a copy needs it.
      const types = loaded.form.components?.map((spec) => spec.type) ?? [];
      if (objectRefs(original.stats).some(({ ref }) => types.includes(ref.split('/')[0]!))) {
        const url = `${props.base}data/${props.ruleset}/${props.type}/${from}.components.json`;
        const compResponse = await fetchFresh(url).catch(() => undefined);
        if (!compResponse?.ok) throw new PartsError();
        originalComponents = (await compResponse.json()) as Entry[];
      }
      const attached = attachComponentDrafts(loaded.form, loaded.form.toDraft(original), originalComponents ?? []);
      const draft = loaded.form.copy ? loaded.form.copy(attached, original, loaded.data) : attached;
      return {
        draft,
        opened: draft,
        saved: { id: `${original.id}-copy`, createdAt: today() },
        original,
        ...(originalComponents && { originalComponents }),
      };
    }
  }
  return undefined;
}

export default function CreatePage(props: CreatePageProps) {
  const { base, ruleset, type, template, label } = props;
  const [loaded, setLoaded] = useState<Loaded>();
  const [failed, setFailed] = useState<string>();
  const [open, setOpen] = useState<Open>();
  const [guestAuthor, setAuthor] = useState(readAuthor);
  const { user } = useAuth();
  const author = authorFor(user, guestAuthor);
  /** Counts edits since the page opened; each one restarts the autosave's wait. */
  const [edits, setEdits] = useState(0);
  /** When the last autosave wrote, which the header shows for a moment; 0 before any. */
  const [autosavedAt, setAutosavedAt] = useState(0);
  const [phone, setPhone] = useState(isPhone);
  const [history, setHistory] = useState<History<Draft>>(emptyHistory);
  const [dialog, setDialog] = useState(false);
  /** The problem picked in the dialog, opened once the dialog has closed. */
  const chosen = useRef<Issue | undefined>(undefined);
  /** Opens the control a problem names, which the page form fills in. */
  const goToProblem = useRef<((issue: Issue) => void) | undefined>(undefined);
  const [menu, setMenu] = useState(false);
  const [, bump] = useState(0);
  const [bin, setBin] = useState(false);
  const [rescaling, setRescaling] = useState(false);
  /** Compare, while it's open; `other` is the side Nearest opens it on. */
  const [comparing, setComparing] = useState<{ other?: string }>();
  const [starting, setStarting] = useState(false);
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [openCard, setOpenCard] = useState<string | undefined>(undefined);

  useEffect(() => {
    (async () => {
      const [moduleFile, formFile, rules, bundleResponse, records, skeletons, calibration] = await Promise.all([
        find(rulesetModules, ruleset, 'index.ts')!(),
        Object.entries(formModules).find(([path]) => path.endsWith(`/${ruleset}/forms/${props.form}.ts`))![1](),
        loadLookupEntries(base, ruleset),
        fetchFresh(`${base}data/${ruleset}/check.json`),
        loadLibrary(base),
        find(skeletonFiles, ruleset, 'skeletons.json')?.().then((file) => file.default) ?? Promise.resolve([] as Skeleton[]),
        loadCalibration(base, ruleset, type),
      ]);
      if (!bundleResponse.ok) throw new Error('check bundle unavailable');
      const form = formFile.default;
      const next: Loaded = {
        module: moduleFile.ruleset,
        form,
        lookups: lookupsFrom(rules),
        rules,
        tables: moduleFile.tables,
        skeletons,
        calibration: calibration.rows,
        profiles: calibration.profiles,
        armor: calibration.armor,
        weapons: calibration.weapons,
        bundle: (await bundleResponse.json()) as CheckBundle,
        records,
        data: await loadData(base, ruleset, form),
      };
      setLoaded(next);
      const opened = (await openFrom(next, props)) ?? { draft: next.form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} } };
      seen.current = opened.changedAt;
      setOpen(opened);
    })().catch((error: unknown) =>
      setFailed(error instanceof PartsError ? 'This entry’s parts couldn’t load, so the copy wasn’t opened. Reload to try again.' : 'The create page couldn’t load. Reload to try again.'),
    );
  }, [base, ruleset, type]);

  useEffect(() => {
    const query = window.matchMedia?.(PHONE);
    if (!query) return;
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const built = useMemo(() => {
    if (!loaded || !open) return undefined;
    const opened = open.opened ?? (open.original ? attachComponentDrafts(loaded.form, loaded.form.toDraft(open.original), open.originalComponents ?? []) : undefined);
    const effective = opened ? copyDraft(open.draft, opened) : open.draft;
    const meta = metaFor({ ruleset, type, name: effective.name, author, ...(open.saved && { saved: open.saved }) });
    const rawParent = loaded.form.toEntry(effective, meta);
    const rawComponents = (loaded.form.components ?? []).flatMap((spec) =>
      spec.toEntries(effective.components?.[spec.type] ?? [], meta),
    );
    return assignIds(rawParent, rawComponents);
  }, [loaded, open, author]);
  const entry = built?.entry;
  const components = built?.components ?? [];
  // The library entries the page form reads (its module's `links`, and what its sheet asks for), each loaded once with
  // its components.
  const links = loaded?.form.links && open ? loaded.form.links(open.draft) : undefined;
  const [asked, setAsked] = useState<readonly string[]>([]);
  const load = useCallback((keys: readonly string[]) => {
    setAsked((now) => (keys.every((key) => now.includes(key)) ? now : [...new Set([...now, ...keys])]));
  }, []);
  const linkKeys = asked.length ? [...(links ?? []), ...asked] : links;
  // The author's own records stand beside them, by `<type>/<id>`; an id the library holds is the library's entry.
  const userLibrary = useUserLibrary();
  const mine = useMemo(() => {
    const held = new Set((loaded?.records ?? []).filter((r) => r.ruleset === ruleset).map((r) => `${r.type}/${r.id}`));
    return new Map(userLibrary.filter((r) => r.ruleset === ruleset && !held.has(`${r.type}/${r.entryId}`)).map((r) => [`${r.type}/${r.entryId}`, r]));
  }, [loaded, userLibrary, ruleset]);
  const ownRecords = useMemo(() => [...mine.values()].map((r) => ({ type: r.type, id: r.entryId, name: displayName(r), saved: r.saved !== null })), [mine]);
  const [linkedCache, setLinkedCache] = useState<ReadonlyMap<string, Entry[]>>(new Map());
  useEffect(() => {
    if (!loaded || !linkKeys) return;
    const parents = new Set((loaded.module.definition.components ?? []).flatMap((c) => c.parents));
    for (const key of linkKeys.filter((k) => !linkedCache.has(k) && !mine.has(k))) {
      loadLinked(base, ruleset, key, parents).then((entries) => setLinkedCache((cache) => new Map(cache).set(key, entries)));
    }
  }, [loaded, linkKeys?.join(' '), mine]);
  const linkedEntries = useMemo(
    () =>
      linkKeys?.flatMap((key) => {
        const own = mine.get(key);
        const slot = own && currentSlot(own);
        return slot ? [slot.entry, ...slot.components] : (linkedCache.get(key) ?? []);
      }),
    [linkKeys?.join(' '), linkedCache, mine],
  );
  const linked = useMemo(
    () => (linkedEntries ? new Map(linkedEntries.map((e) => [`${e.type}/${e.id}`, e])) : undefined),
    [linkedEntries],
  );
  const loss = useMemo(
    () => (loaded && open?.original ? roundTripLoss(open.original, loaded.form, open.originalComponents) : []),
    [loaded, open?.original, open?.originalComponents],
  );
  // The bundle's schemas compile once per page, not on every edit.
  const checkContext = useMemo(() => (loaded ? contextFromBundle(loaded.bundle, loaded.module, registryJson as unknown as Registry, new Set()) : undefined), [loaded]);
  const otherNames = useMemo(
    () => new Set((loaded?.records ?? []).filter((r) => r.ruleset === ruleset && r.type === type && r.id !== entry?.id).map((r) => r.name)),
    [loaded, entry?.id],
  );
  // The checks that find a library entry by its name, as the validator does.
  const named = useMemo(() => {
    const byName = new Map((loaded?.records ?? []).filter((r) => r.ruleset === ruleset).map((r) => [`${r.type}/${r.name}`, `${r.type}/${r.id}`]));
    return (of: string, name: string) => byName.get(`${of}/${name}`);
  }, [loaded]);
  const problems: (Issue & { text: string })[] = useMemo(() => {
    if (!checkContext || !entry) return [];
    const labels = partLabels(components);
    const called = new Map<string, string>([
      ...(loaded?.records ?? []).filter((r) => r.ruleset === ruleset).map((r) => [`${r.type}/${r.id}`, r.name] as const),
      ...(linkedEntries ?? []).map((e) => [`${e.type}/${e.id}`, e.name] as const),
      ...components.map((c, i) => [`${c.type}/${c.id}`, labels[i]!] as const),
    ]);
    // An entry of the author's own isn't in the Library, where a published entry's refs must resolve.
    const unpublished = objectRefs(entry.stats).filter(({ ref }) => links?.includes(ref) && mine.has(ref));
    const stats = open?.draft.stats;
    let derived: Derived | undefined;
    if (type === 'creature') {
      try {
        derived = loaded!.module.derive(type, loaded!.form.derivable?.(stats) ?? stats) as unknown as Derived;
      } catch {
        derived = undefined;
      }
    }
    return [
      ...draftProblems(entry, { ...checkContext, names: otherNames }, loss, components, linkedEntries ?? [], { full: true, named }),
      ...unpublished.map(({ path, ref }): Issue => ({ level: 'warning', message: `${path}: ${called.get(ref)} is only in your library, so it must be published before this ${label.toLowerCase()}` })),
    ].map((issue) => {
      // A save leaves blank items out, so a path's numbers are counted again as the form's lists are.
      const message = nameRefs(draftPath(issue.message, stats, entry.stats, (item) => prune(item) !== undefined), called);
      return { level: issue.level, message, text: problemText(message, { stats, derived }) };
    });
  }, [checkContext, otherNames, entry, loss, components, linkedEntries, mine]);
  // A warning is a note: listed apart, and no problem.
  const errors = problems.filter((issue) => issue.level === 'error');
  const notes = problems.filter((issue) => issue.level === 'warning');

  // The editors' chips follow the draft a beat behind the typing, so a long edit derives once.
  const [settled, setSettled] = useState<Entry>();
  useEffect(() => {
    const timer = setTimeout(() => setSettled(entry), 200);
    return () => clearTimeout(timer);
  }, [entry]);
  const parts = open?.draft.components;
  const ownParts = useMemo(
    () =>
      Object.entries(parts ?? {}).flatMap(([partType, drafts]) =>
        (drafts as { id?: string; name: string }[]).flatMap((d) => (d.id ? [{ type: partType, id: d.id, name: d.name }] : [])),
      ),
    [parts],
  );
  // A spell's blank values start from its level and its effect's first roll, read as typed: a phrase can follow them at once.
  const spell = type === 'spell' ? (entry?.stats as SpellStats | undefined) : undefined;
  const level = spell?.level;
  const rolled = findRolls(spell?.effect ?? '')[0]?.dice;
  const area = spellHasArea(spell);
  const env = useMemo<EditorEnv | null>(() => {
    if (!loaded) return null;
    // A draft's own parts are named by the ids they opened with, which its text's refs use until it saves.
    const held = loaded.records.filter((r) => r.ruleset === ruleset);
    const records = [...held, ...ownParts];
    const { tables, rules, bundle } = loaded;
    let derived: DerivedCreature | undefined;
    if (type === 'creature' && settled) {
      try {
        derived = loaded.module.derive(type, loaded.form.derivable?.(settled.stats) ?? settled.stats) as unknown as DerivedCreature;
      } catch {
        derived = undefined;
      }
    }
    const tokenText = tables && derived ? (body: string) => {
      const { token } = parseToken(body, tables);
      return token ? renderToken(token, derived!) : undefined;
    } : undefined;
    return {
      type,
      ...(tables && { tables }),
      ...(derived && { derived }),
      ...(tokenText && { tokenText }),
      tokens: tables ? CREATURE_TOKENS : [],
      refs: (query) => refChoices(query, records, rules),
      refLabel: refNames(records, rules),
      textRefs: textRefs(held, rules, ruleset, ownParts),
      baseItem: loaded.lookups.base,
      mentions: mentionFinder(mentionTerms(rules)),
      snippets: (kind) => snippetsFor(loaded.skeletons, type, kind),
      slots: slotSpecs({ type, rules, library: held, ...(tokenText && { tokenText }), ...(derived && { derived }), ...(level !== undefined && { level }), ...(rolled !== undefined && { effect: rolled }), area }),
      blocklist: checkContext?.blocklist ?? termMatcher(bundle.blocklist),
      srdNames: checkContext?.srdNames ?? srdNamesOf(bundle.manifest),
    };
  }, [loaded, checkContext, settled, type, ownParts, level, rolled, area]);

  // Suggestions follow the settled draft, so a long edit works them out once.
  const suggestions = useMemo(() => {
    if (!loaded || !settled) return undefined;
    try {
      return suggestionsFor(type, loaded.form.derivable?.(settled.stats) ?? settled.stats, { balance: balance as Balance, ...(loaded.tables && { tables: loaded.tables }), rows: loaded.calibration, armor: loaded.armor, exclude: [settled.id, ...(open?.original ? [open.original.id] : [])] });
    } catch {
      // A suggestion never stops the form.
      return undefined;
    }
  }, [loaded, settled, open?.original, type]);
  const suggestEnv = useMemo<SuggestEnv>(() => ({
    field: (name) => {
      const found = suggestions?.fields[name];
      return { chips: visibleChips(suggestions, name, dismissed), ...(found?.percentile && { percentile: found.percentile }), ...(found?.uncounted && { uncounted: found.uncounted }) };
    },
    armor: loaded?.armor ?? [],
    weapons: loaded?.weapons ?? [],
    spellLevel: (ref) => loaded?.calibration.spell?.find((row) => `spell/${row.id}` === ref)?.level as number | undefined,
    dismiss: (id) => setDismissed((now) => new Set(now).add(id)),
  }), [suggestions, dismissed, loaded?.armor, loaded?.weapons, loaded?.calibration]);

  useEffect(() => {
    const issue = chosen.current;
    if (dialog || !issue) return;
    chosen.current = undefined;
    goToProblem.current?.(issue);
  }, [dialog]);

  // Undo and redo by keyboard, except inside a field, whose own history it keeps.
  const steps = useRef<{ back: () => void; forward: () => void } | undefined>(undefined);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || event.altKey) return;
      const at = event.target as Element | null;
      if (at?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      if (event.shiftKey) steps.current?.forward();
      else steps.current?.back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Every edit autosaves AUTOSAVE_MS after the last one, into the active profile's user library. The first edit is written
  // at once, so the address names the draft before a reload could open the page it started from. That write takes a free
  // id and fixes it, as a first save does; an unnamed draft is `untitled` until its first save.
  const latest = useRef<{ open?: Open; entry?: Entry; components: Entry[] }>({ components: [] });
  latest.current = { open, entry, components };
  /** The pending autosave, which Save cancels: it would write the same copy again, newer than the save. */
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The profile the draft was opened under; nothing is written into another's library. */
  const owner = useRef<DraftOwner | undefined>(undefined);
  useEffect(() => {
    owner.current = watchDraftOwner();
    return () => owner.current?.stop();
  }, []);
  /** When this page last read or wrote the draft's record. */
  const seen = useRef<string | undefined>(undefined);
  const [conflict, setConflict] = useState(false);
  const conflicted = useRef(false);
  /** Whether this page holds an edit it didn't write, because another tab had changed the draft. */
  const unwritten = useRef(false);
  const settle = () => {
    conflicted.current = false;
    unwritten.current = false;
    setConflict(false);
  };
  /** Whether another tab has changed the draft since this page last did, from when this page writes nothing. */
  const changedElsewhere = (key: string | undefined): boolean => {
    if (!conflicted.current && key && owner.current?.active() !== false) {
      const at = loadDraft(key)?.updatedAt;
      if (at !== undefined && at !== seen.current) {
        conflicted.current = true;
        setConflict(true);
      }
    }
    return conflicted.current;
  };
  // Another tab's write shows at once, not only at this page's next one.
  useEffect(() => {
    changedElsewhere(latest.current.open?.key);
  }, [userLibrary]);
  /** Takes in this page's own write under `key`. */
  const wrote = (key: string) => {
    seen.current = loadDraft(key)?.updatedAt;
    showAddress(key);
  };
  const autosave = () => {
    pending.current = undefined;
    const { open: now, entry: current, components: parts } = latest.current;
    if (!now || !current || owner.current?.active() === false) return;
    if (changedElsewhere(now.key)) {
      unwritten.current = true;
      return;
    }
    const kept = now.key ? { entry: current, components: parts } : assignIds({ ...current, id: freeId(current) }, parts);
    const key = autosaveDraft(kept.entry, new Date(), undefined, kept.components, now.key ?? draftKey(kept.entry));
    wrote(key);
    if (!now.key) setOpen((o) => o && { ...o, key, saved: { id: kept.entry.id, createdAt: kept.entry.meta.createdAt } });
    setAutosavedAt(Date.now());
  };
  useEffect(() => {
    if (edits === 0) return;
    const timer = setTimeout(autosave, latest.current.open?.key ? AUTOSAVE_MS : 0);
    pending.current = timer;
    return () => clearTimeout(timer);
  }, [edits]);
  // Leaving the page writes an edit still waiting for its autosave.
  const flush = () => {
    if (pending.current === undefined) return;
    clearTimeout(pending.current);
    autosave();
  };
  /** Writes this page's version as a fork of its draft, which keeps the other tab's, and goes on in the fork. */
  const forkMine = () => {
    const { open: now, entry: current, components: parts } = latest.current;
    if (!now || !current) return;
    const forked = now.key ? forkDraft(now.key) : undefined;
    settle();
    const kept = assignIds({ ...current, id: forked?.split('/').pop() ?? current.id }, parts);
    clearTimeout(pending.current);
    pending.current = undefined;
    const key = autosaveDraft(kept.entry, new Date(), undefined, kept.components, forked ?? now.key ?? draftKey(kept.entry));
    wrote(key);
    setOpen((o) => o && { ...o, key, saved: { id: kept.entry.id, createdAt: kept.entry.meta.createdAt } });
  };
  // A page that stopped writing because another tab changed the draft keeps what it changed since as a fork.
  const leave = () => {
    flush();
    if (unwritten.current && owner.current?.active() !== false) forkMine();
  };
  useEffect(() => {
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);
  // A first save, or signing in with a guest draft, can move it to a new key; the page and its address follow.
  useEffect(() => {
    const follow = (event: Event) => {
      const renames = (event as CustomEvent<Record<string, string>>).detail ?? {};
      const url = new URL(window.location.href);
      const moved = renames[url.searchParams.get('draft') ?? ''];
      if (moved) {
        url.searchParams.set('draft', moved);
        window.history.replaceState(window.history.state, '', url);
      }
      setOpen((o) => {
        const to = o?.key ? renames[o.key] : undefined;
        return o && to ? { ...o, key: to, saved: { id: to.split('/').pop()!, createdAt: o.saved?.createdAt ?? today() } } : o;
      });
    };
    window.addEventListener(USER_LIBRARY_RENAMED_EVENT, follow);
    return () => window.removeEventListener(USER_LIBRARY_RENAMED_EVENT, follow);
  }, []);
  useEffect(() => {
    if (autosavedAt === 0) return;
    const timer = setTimeout(() => setAutosavedAt(0), AUTOSAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [autosavedAt]);

  if (failed) return <p class="create-page__status" role="alert">{failed}</p>;
  if (!loaded || !open || !entry) return <p class="create-page__status">Loading the {label.toLowerCase()} form…</p>;

  const { form } = loaded;
  const commit = (draft: Draft) => {
    setHistory((now) => record(now, open.draft, Date.now()));
    setOpen({ ...open, draft });
    setEdits((n) => n + 1);
  };
  // An edit can move or remove a locked item, which the lock follows.
  const change = (draft: Draft) => commit(remapLocks(open.draft, draft));
  // A tool's change leaves every locked field and item as it was.
  const changeByTool = (draft: Draft) => commit(keepLocked(open.draft, draft));
  const lockEnv: LockEnv = { has: (path) => isLocked(open.draft, path), toggle: (path) => commit(toggleLock(open.draft, path)) };
  const stepBack = () => {
    const step = undoStep(history, open.draft);
    if (!step) return;
    setHistory(step.history);
    setOpen({ ...open, draft: step.value });
    setEdits((n) => n + 1);
  };
  const stepForward = () => {
    const step = redoStep(history, open.draft);
    if (!step) return;
    setHistory(step.history);
    setOpen({ ...open, draft: step.value });
    setEdits((n) => n + 1);
  };
  steps.current = { back: stepBack, forward: stepForward };

  const derived = (() => {
    try {
      return loaded.module.derive(type, form.derivable?.(entry.stats) ?? entry.stats) as Record<string, unknown>;
    } catch {
      return {};
    }
  })();
  const deriveFor = (stats: unknown, ofType = type): Record<string, unknown> => {
    try {
      return loaded.module.derive(ofType, stats) as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  const names = new Map(loaded.records.map((r) => [`${r.type}/${r.id}`, r.name]));

  const rulesetRecords = loaded.records.filter((r) => r.ruleset === ruleset);
  const pageRecords = pickRecords(rulesetRecords, loaded.rules);

  // Writes the draft (and its components, if any) to the store and returns its key. A first save takes a free id, so it never replaces another draft.
  const store = (): string | undefined => {
    if (owner.current?.active() === false) {
      showToast('This draft belongs to another profile. Switch back to save it.');
      return undefined;
    }
    if (changedElsewhere(open.key)) {
      showToast('This draft was changed in another tab.');
      return undefined;
    }
    clearTimeout(pending.current);
    pending.current = undefined;
    const stored = open.key ? { entry, components } : assignIds({ ...entry, id: freeId(entry) }, components);
    const key = saveDraft(stored.entry, new Date(), undefined, stored.components, open.key ?? draftKey(stored.entry));
    wrote(key);
    setOpen({ ...open, key, saved: { id: key.split('/').pop()!, createdAt: stored.entry.meta.createdAt } });
    return key;
  };
  const save = () => {
    const key = store();
    if (key) showToast(`Saved ${entry.name || key.split('/').pop()}`, { link: { label: 'Your library', href: `${base}your-library/` } });
  };
  // Another tab's version in place of this one's, which Undo brings back.
  const loadTheirs = () => {
    const theirs = open.key ? loadDraft(open.key) : undefined;
    settle();
    if (!theirs) return;
    clearTimeout(pending.current);
    pending.current = undefined;
    seen.current = theirs.updatedAt;
    setHistory((now) => record({ ...now, at: 0 }, open.draft, Date.now()));
    setOpen({ ...open, draft: attachComponentDrafts(form, form.toDraft(theirs.entry), theirs.components), saved: { id: theirs.entry.id, createdAt: theirs.entry.meta.createdAt } });
  };
  const remove = (key: string) => {
    const own = key === open.key;
    // Undo brings back what was written, so an edit still waiting goes in first.
    if (own) flush();
    const gone = deleteDraft(key);
    if (!gone) return;
    if (own) settle();
    // The dialog is modal, which would leave the toast's Undo out of reach.
    setMenu(false);
    bump((n) => n + 1);
    showToast(`Deleted ${displayName(gone)}.`, {
      action: {
        label: 'Undo',
        run: () => {
          restoreDraft(gone);
          bump((n) => n + 1);
        },
      },
    });
  };
  const openComponent = (() => {
    if (!openCard || components.length === 0) return undefined;
    if (form.componentAt) return form.componentAt(openCard, components, entry);
    const byRef = components.find((c) => `${c.type}/${c.id}` === openCard);
    if (byRef) return byRef;
    const match = /^([a-z-]+)\.(\d+)$/.exec(openCard);
    if (match) return components.filter((c) => c.type === match[1])[Number(match[2])];
    return undefined;
  })();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(entryJson(openComponent ?? entry));
      showToast('JSON copied');
    } catch {
      showToast("Copying isn't allowed here");
    }
  };
  const download = () => {
    if (components.length > 0) {
      downloadFile({ name: `${entry.id}.zip`, type: 'application/zip', data: new Blob([draftZip(entry, components)], { type: 'application/zip' }) });
    } else {
      downloadFile({ name: `${entry.id}.json`, type: 'application/json', data: entryJson(entry) });
    }
  };
  const setAuthorText = (value: string) => {
    setAuthor(value);
    // Who the author is changes a draft, but doesn't start one.
    if (open.key || edits > 0) setEdits((n) => n + 1);
    try {
      window.localStorage.setItem(AUTHOR_STORAGE_KEY, value);
    } catch {
      // Storage is blocked: the author lasts only for the page.
    }
  };
  const drafts = groupForks(listDrafts(ruleset, type));
  const fork = () => {
    const key = store();
    const forked = key && forkDraft(key);
    if (forked) window.location.assign(`?draft=${encodeURIComponent(forked)}`);
  };
  const compareOptions: CompareOption[] = [
    { value: 'current', label: open.draft.name || `This ${label.toLowerCase()}`, group: 'This draft' },
    ...drafts.map(({ draft }) => ({ value: `draft:${draft.key}`, label: draft.entry.name || draft.entry.id, group: 'Saved drafts' })),
    ...loaded.records.filter((r) => r.ruleset === ruleset && r.type === type).map((r) => ({ value: `library:${r.id}`, label: r.name, group: 'Library' })),
  ];
  const loadSide = async (value: string): Promise<Slot | undefined> => {
    if (value === 'current') return { entry, components };
    if (value.startsWith('draft:')) return loadDraft(value.slice(6));
    const parents = new Set((loaded.module.definition.components ?? []).flatMap((c) => c.parents));
    const [found, ...parts] = await loadLinked(base, ruleset, `${type}/${value.slice(8)}`, parents);
    return found && { entry: found, components: parts };
  };
  const renderSide = (other: Slot) => {
    const sideTarget = form.target?.(other.entry);
    return (
      <PreviewBoundary>
        <EntryWithParts template={template} entry={other.entry} components={other.components} derived={deriveFor(other.entry.stats)} refs={{ names: refTargetNames(rulesetRecords, loaded.rules), ruleset, plain: true }} lookups={loaded.lookups} module={loaded.module} {...(sideTarget && { target: sideTarget })} />
      </PreviewBoundary>
    );
  };
  const canStart = type === 'creature' && loaded.tables !== undefined && !open.original && !(open.key && isSavedDraft(open.key)) && Object.keys(loaded.profiles).length > 0;
  const startFromChoice = async ({ type: creatureType, role, cr }: { type: string; role: Role; cr: number }) => {
    const rows = (loaded.calibration.creature ?? []) as unknown as CreatureRow[];
    const found = donorRows(rows, balance as Balance, creatureType, role, cr);
    const donors = (
      await Promise.all(
        found.map(async (row) => {
          const response = await fetchFresh(`${base}data/${ruleset}/creature/${row.id}.json`);
          return response.ok ? (((await response.json()) as Entry).stats as CreatureStats) : undefined;
        }),
      )
    ).filter((stats): stats is CreatureStats => stats !== undefined);
    const stats = startFrom({ type: creatureType, cr, profile: loaded.profiles[creatureType]!, donors, balance: balance as Balance, tables: loaded.tables! });
    changeByTool({ ...open.draft, stats });
  };

  const showParts = Boolean(form.takesParts);
  // A blank creature says where to start, until its first edit.
  const offerStart = canStart && edits === 0 && !open.key;
  const moreItems: MenuItem[] = [
    { label: 'Download', onSelect: download },
    { label: 'Copy JSON', onSelect: () => void copy() },
    ...(showParts ? [{ label: 'Parts', onSelect: () => setBin(true) }] : []),
    { label: 'Fork', onSelect: fork },
    { label: 'Compare', onSelect: () => setComparing({}) },
    ...(canStart ? [{ label: 'Start from', onSelect: () => setStarting(true) }] : []),
    ...(type === 'creature' && loaded.tables ? [{ label: 'Rescale', onSelect: () => setRescaling(true) }] : []),
    { label: 'Drafts', onSelect: () => setMenu(true) },
  ];

  /** What the parts bin and Nearest's parts list both take with. */
  const takeProps = {
    whyNot: (part: Part) => whyNot(open.draft, type, part),
    reasonText: (why: WhyNot) => whyNotText(why, type),
    takes: (part: Part) => takes(type, part),
    take: (part: Part) => changeByTool(takePart(open.draft, type, part)),
  };

  const neighboursNode =
    suggestions && suggestions.neighbours.length > 0 ? (
      <Neighbours
        neighbours={suggestions.neighbours}
        load={async (id) => {
          const response = await fetchFresh(`${base}data/${ruleset}/${type}/${id}.json`);
          return response.ok ? ((await response.json()) as Entry) : undefined;
        }}
        onCompare={(id) => setComparing({ other: `library:${id}` })}
        {...(showParts && { parts: (other: Entry) => <PartsList key={other.id} entry={other} {...takeProps} /> })}
      />
    ) : undefined;

  const actions = (
    <div class="page-hero__buttons">
      <span class="create-header__autosaved" role="status">{autosavedAt > 0 ? 'Autosaved' : ''}</span>
      <Button variant="icon" label="Undo" onClick={stepBack} disabled={history.past.length === 0}><UndoIcon /></Button>
      <Button variant="icon" label="Redo" onClick={stepForward} disabled={history.future.length === 0}><RedoIcon /></Button>
      <Button variant="primary" class="create-header__save" onClick={save}>Save</Button>
      <Menu id="create-more" label="More" items={moreItems} />
    </div>
  );
  const count = (
    <Button class="create-header__problems" onClick={() => setDialog(true)} count={errors.length}>
      {errors.length === 0 ? 'No problems' : 'Problems'}
    </Button>
  );
  const firstLinks = (
    <ul aria-label="First problems">
      {firstProblems(errors).map(({ label: field, issue }) => (
        <li key={field}>
          <Button variant="link" onClick={() => goToProblem.current?.(issue)}>{field}</Button>
        </li>
      ))}
    </ul>
  );
  // The dialog closes first, so focus lands on the control instead of going back to the count.
  const leadTo = (issue: Issue) => {
    chosen.current = issue;
    setDialog(false);
  };
  const problemList = (issues: typeof errors) => (
    <ul class="create-problems">
      {issues.map((issue, i) => (
        <li key={i} data-level={issue.level}>
          <Button variant="link" onClick={() => leadTo(issue)}>{issue.text}</Button>
        </li>
      ))}
    </ul>
  );

  return (
    <div class="create-page" data-type={type}>
      <PageHero
        size="tool"
        class="create-header"
        eyebrow={open.draft.name ? `Create · ${open.draft.name}` : 'Create'}
        name={`New ${label}`}
        {...(!phone && { corner: actions })}
        {...((!phone || errors.length > 0) && {
          footer: (
            <div class="page-hero__links">
              {!phone && count}
              {firstLinks}
            </div>
          ),
        })}
      />
      {/* On a phone the buttons and the count leave the header, to stay at the top as the page scrolls. */}
      {phone && (
        <div class="create-bar">
          {actions}
          {count}
        </div>
      )}
      {offerStart && (
        <p class="create-start">
          <Button variant="link" onClick={() => setStarting(true)}>
            Start from a type, role, and challenge rating
          </Button>
        </p>
      )}
      {conflict && (
        <div class="create-conflict" role="alert">
          <Callout>
            <p>This draft was changed in another tab.</p>
            <Button onClick={loadTheirs}>Load that version</Button>
            <Button onClick={forkMine}>Keep both</Button>
          </Callout>
        </div>
      )}
      <LockContext.Provider value={lockEnv}>
        <SuggestContext.Provider value={suggestEnv}>
          <EditorEnvContext.Provider value={env}>
            <PageForm
              form={form}
              type={type}
              draft={open.draft}
              onChange={change}
              derived={derived}
              library={pageRecords}
              {...(linked && { linked })}
              rules={loaded.bundle.rules?.primitives}
              load={load}
              mine={ownRecords}
              data={loaded.data}
              {...(entry && { id: entry.id })}
              author={author}
              user={user}
              onAuthorChange={setAuthorText}
              problems={problems}
              marks={edits > 0}
              goToProblem={goToProblem}
              phone={phone}
              onOpenChange={setOpenCard}
              {...(neighboursNode && { neighbours: neighboursNode })}
            />
          </EditorEnvContext.Provider>
        </SuggestContext.Provider>
      </LockContext.Provider>
      <PartsBin
        open={bin}
        onClose={() => setBin(false)}
        phone={phone}
        records={loaded.records.filter((r) => r.ruleset === ruleset)}
        purpose={partsPurpose(type)}
        typeLabel={(t) => (registryJson as unknown as Registry)[ruleset]?.types[t]?.label ?? t}
        load={async (t, id) => {
          const response = await fetchFresh(`${base}data/${ruleset}/${t}/${id}.json`);
          return response.ok ? ((await response.json()) as Entry) : undefined;
        }}
        render={(other) => {
          const otherTemplate = templateFor((registryJson as unknown as Registry)[ruleset]?.types[other.type]?.template) as StatBlockName | undefined;
          return otherTemplate && partsOf(other).length > 0 ? (
            <PreviewBoundary>
              <StatBlockView template={otherTemplate} entry={other} derived={deriveFor(other.stats, other.type)} refs={{ names, ruleset }} lookups={loaded.lookups} module={loaded.module} />
            </PreviewBoundary>
          ) : null;
        }}
        {...takeProps}
      />
      {loaded.tables && type === 'creature' && (
        <RescaleDialog
          open={rescaling}
          onClose={() => setRescaling(false)}
          crs={balance.creature.map((row) => row.cr)}
          current={(open.draft.stats as CreatureStats).cr}
          locked={isLocked(open.draft, 'cr')}
          label={formatCr}
          preview={(cr) => rescale(open.draft.stats as CreatureStats, cr, balance as Balance, loaded.tables!, (path) => isLocked(open.draft, path), loaded.armor)}
          apply={(result: Rescaled) => changeByTool({ ...open.draft, stats: result.stats })}
        />
      )}
      <CompareDialog open={comparing !== undefined} onClose={() => setComparing(undefined)} phone={phone} options={compareOptions} {...(comparing?.other && { other: comparing.other })} load={loadSide} render={renderSide} {...(!form.target && { changes: changesBetween })} />
      {canStart && (
        <ArchetypeDialog
          open={starting}
          onClose={() => setStarting(false)}
          // The blank page's own line goes with the first edit, so a start from it leads to the name.
          returnFocus={() => (document.activeElement === document.body ? document.querySelector<HTMLElement>('.page-form__sheet [data-control-path="name"]') : undefined)}
          choices={startChoices((loaded.calibration.creature ?? []) as unknown as CreatureRow[], loaded.profiles, balance as Balance)}
          crs={balance.creature.map((row) => row.cr)}
          crLabel={formatCr}
          replaces={JSON.stringify(open.draft.stats) !== JSON.stringify(form.blank?.().stats)}
          start={startFromChoice}
        />
      )}
      <Dialog id="create-drafts" class="create-dialog" label="Saved drafts" open={menu} onClose={() => setMenu(false)}>
        <h2>Saved drafts</h2>
        <ul class="create-drafts" aria-label="Saved drafts">
          {drafts.length === 0 && <li>No saved drafts</li>}
          {drafts.map(({ draft: saved, fork: isFork }) => (
            <li key={saved.key} data-fork={isFork ? 'true' : undefined}>
              <a href={`?draft=${encodeURIComponent(saved.key)}`}>{isFork ? 'Fork: ' : ''}{saved.entry.name || saved.entry.id}</a>
              <Button variant="ghost" onClick={() => remove(saved.key)}>Delete</Button>
            </li>
          ))}
        </ul>
        <Button onClick={() => setMenu(false)}>Close</Button>
      </Dialog>
      <Dialog id="create-problems" class="create-dialog" label="Problems" open={dialog} onClose={() => setDialog(false)}>
        <h2>Problems</h2>
        {errors.length === 0 ? <p>None. The entry is valid and the form loses nothing from it.</p> : problemList(errors)}
        {notes.length > 0 && (
          <>
            <h3>
              Notes <Count value={notes.length} variant="plain" />
            </h3>
            {problemList(notes)}
          </>
        )}
        <pre class="create-json">{entryJson(entry)}</pre>
        <Button onClick={() => setDialog(false)}>Close</Button>
      </Dialog>
    </div>
  );
}
