// A prose field of a create form (docs/site/create.md#the-editor-in-the-forms): the rules-text editor with the library and the ruleset behind
// it, and under it what the validator would say as the author types: the blocklist, a literal number a token replaces, and a bad
// token. The slots left to fill are counted at the editor's corner, so none pushes the page.
import { useContext } from 'preact/hooks';
import { problemText } from '#site/components/create/problem-text.ts';
import Button from '#site/components/shared/Button.tsx';
import { keepFocus } from '#site/components/shared/focus.ts';
import RulesTextEditor from '#site/components/shared/RulesTextEditor.tsx';
import { blocklistMessages, convertLiteral, literalsIn, tokenErrors, typedDamage } from '#site/lib/create/editor-support.ts';
import type { TextKind } from '#site/lib/create/skeletons.ts';
import { editableAreas, editableRolls } from '#site/lib/create/slots.ts';
import type { SlotKind } from '#lib/slots.ts';
import { parseToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import { EditorEnvContext } from './editor-env.ts';
import SlotEditor from './SlotEditor.tsx';

export interface RulesFieldProps {
  label: string;
  hint?: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** What the field is for, which decides what `/` offers. `lore` is flavour, not rules text: no tokens, no literal-number check. */
  kind?: TextKind;
  /** What's around the field already names it, such as a section's heading. */
  hideLabel?: boolean;
  /** What an empty one-line field says. */
  placeholder?: string;
}

/** The kind of slot whose form words each thing a chip can hold. */
const FORM_OF: Partial<Record<string, SlotKind>> = { dmg: 'damage', atk: 'attack-bonus', dc: 'save-dc', 'authored-dc': 'save-dc', mod: 'modifier' };
const TITLES: Partial<Record<SlotKind, string>> = { area: 'Area', condition: 'Condition', damage: 'Damage', dice: 'Dice', 'attack-bonus': 'Attack bonus', 'save-dc': 'Save DC', modifier: 'Ability modifier' };

export default function RulesField({ label, hint, value, onChange, kind = 'rules', hideLabel, placeholder }: RulesFieldProps) {
  const env = useContext(EditorEnvContext);
  const text = value ?? '';
  // A one-line text holds links only: nothing to fill, and no values to write.
  const line = kind === 'line';
  const rules = env?.type === 'creature' && kind !== 'lore' && !line;
  const literals = rules && env?.tables ? literalsIn(text, env.derived, env.tables) : [];
  const notes = [
    ...blocklistMessages(text, env?.blocklist).map((message) => ({ level: 'error', message })),
    ...(rules && env?.tables ? tokenErrors(text, env.tables).map((message) => ({ level: 'error', message })) : []),
  ];
  const tokenText = rules ? env?.tokenText : undefined;
  const reads = (words: string) => (tokenText ? words.replace(/\{((?!ref:)[^{}]*)\}/g, (raw, body: string) => tokenText(body) ?? raw) : words);
  /** The control of one kind on a value already written. */
  const reopen = (written: string, kind: SlotKind, replace: (text: string) => void, keep: (text: string) => void) => {
    const spec = env?.slots?.[kind];
    const values = spec?.control === 'form' ? spec.read?.(written) : undefined;
    return spec && values ? <SlotEditor label={TITLES[kind]!} spec={spec} values={values} onFill={replace} reads={reads} onDraft={keep} /> : null;
  };
  return (
    <div class="create-field create-field--prose" role="group" aria-label={label}>
      {!hideLabel && <span class="create-field__label" aria-hidden="true">{label}</span>}
      <div class="create-field__body">
      <RulesTextEditor
        label={label}
        hideLabel
        value={text}
        onChange={(next) => onChange(next === '' ? undefined : next)}
        line={line}
        {...(placeholder !== undefined && { placeholder })}
        {...(env && {
          refs: env.refs,
          refLabel: env.refLabel,
          mentions: env.mentions,
          snippets: env.snippets(kind),
          slotEditor: (slot, fill) => {
            const spec = env.slots?.[slot.kind];
            return spec && spec.control !== 'text' ? <SlotEditor label={slot.label} spec={spec} onFill={fill} reads={reads} /> : null;
          },
          chipEditor: (body, replace, keep) => {
            // A condition is one of a short list; any other link is searched for.
            const conditions = env.slots?.condition;
            if (body.startsWith('ref:condition/') && conditions) return { title: TITLES.condition!, control: <SlotEditor label={TITLES.condition!} spec={conditions} onFill={replace} /> };
            const token = tokenText && env.tables && parseToken(body, env.tables).token;
            const kind = token ? FORM_OF[token.kind] : undefined;
            const control = kind && reopen(`{${body}}`, kind, replace, keep);
            return control ? { title: TITLES[kind!]!, control } : null;
          },
          ...(tokenText && { tokenText, tokens: env.tokens }),
          ...(env.tables && env.derived && tokenText && { typedToken: (phrase: string) => typedDamage(phrase, env.derived!, env.tables!) }),
          // Areas are words with their shape linked in any text; damage and dice are words too, but for a creature's, which are tokens.
          ...(!line && {
            values: {
              find: (words: string) => [...(env.type === 'creature' ? [] : editableRolls(words)), ...editableAreas(words)].sort((a, b) => a.from - b.from),
              editor: reopen,
            },
          }),
        })}
      />
      {hint && <span class="create-field__hint">{hint}</span>}
      {(notes.length > 0 || literals.length > 0) && (
        <ul class="create-field__notes" aria-label={`${label} checks`}>
          {notes.map((note) => (
            <li key={note.message} data-level={note.level}>{note.message}</li>
          ))}
          {literals.map((literal) => (
            <li key={literal.match} data-level="error">
              {problemText(literal.message).replace(/^./, (c) => c.toUpperCase())}
              {literal.token && <Button onClick={(event: Event) => (keepFocus((event.currentTarget as Element).closest('li')), onChange(convertLiteral(text, literal)))}>Convert to token</Button>}
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}
