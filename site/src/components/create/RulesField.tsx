// A prose field of a create form (docs/site/create.md#the-editor-in-the-forms): the rules-text editor with the library and the ruleset behind
// it, and under it what the validator would say as the author types: the blocklist, a literal number a token replaces, and a bad
// token. The slots left to fill are counted at the editor's corner, so none pushes the page.
import { useContext } from 'preact/hooks';
import { problemText } from '#site/components/create/problem-text.ts';
import Button from '#site/components/shared/Button.tsx';
import RulesTextEditor from '#site/components/shared/RulesTextEditor.tsx';
import { blocklistMessages, convertLiteral, literalsIn, tokenErrors, typedDamage } from '#site/lib/create/editor-support.ts';
import { editableRolls } from '#site/lib/create/slots.ts';
import type { SlotKind } from '#lib/slots.ts';
import { EditorEnvContext } from './editor-env.ts';
import SlotEditor from './SlotEditor.tsx';

export interface RulesFieldProps {
  label: string;
  hint?: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Lore and flavor, not rules text: no tokens, no literal-number check. */
  lore?: boolean;
  /** What's around the field already names it, such as a section's heading. */
  hideLabel?: boolean;
}

export default function RulesField({ label, hint, value, onChange, lore, hideLabel }: RulesFieldProps) {
  const env = useContext(EditorEnvContext);
  const text = value ?? '';
  const rules = env?.type === 'creature' && !lore;
  const literals = rules && env?.tables ? literalsIn(text, env.derived, env.tables) : [];
  const notes = [
    ...blocklistMessages(text, env?.blocklist).map((message) => ({ level: 'error', message })),
    ...(rules && env?.tables ? tokenErrors(text, env.tables).map((message) => ({ level: 'error', message })) : []),
  ];
  const tokenText = rules ? env?.tokenText : undefined;
  const reads = (words: string) => (tokenText ? words.replace(/\{((?!ref:)[^{}]*)\}/g, (raw, body: string) => tokenText(body) ?? raw) : words);
  /** The control of one kind on a value already written. */
  const reopen = (kind: SlotKind, written: string, replace: (text: string) => void) => {
    const spec = env?.slots?.[kind];
    const values = spec?.control === 'form' ? spec.read?.(written) : undefined;
    return spec && values ? <SlotEditor label={kind === 'damage' ? 'Damage' : 'Dice'} spec={spec} values={values} onFill={replace} reads={reads} /> : null;
  };
  return (
    <div class="create-field create-field--prose" role="group" aria-label={label}>
      {!hideLabel && <span class="create-field__label">{label}</span>}
      <div class="create-field__body">
      <RulesTextEditor
        label={label}
        hideLabel
        value={text}
        onChange={(next) => onChange(next === '' ? undefined : next)}
        {...(env && {
          refs: env.refs,
          refLabel: env.refLabel,
          mentions: env.mentions,
          snippets: lore ? [] : env.snippets,
          slotEditor: (slot, fill) => {
            const spec = env.slots?.[slot.kind];
            return spec && spec.control !== 'text' ? <SlotEditor label={slot.label} spec={spec} onFill={fill} reads={reads} /> : null;
          },
          ...(tokenText && {
            tokenText,
            tokens: env.tokens,
            tokenEditor: (body, replace) => {
              const control = reopen('damage', `{${body}}`, replace);
              return control && { title: 'Damage', control };
            },
          }),
          ...(env.tables && env.derived && tokenText && { typedToken: (phrase: string) => typedDamage(phrase, env.derived!, env.tables!) }),
          // A creature's damage is a token; any other text says it in words.
          ...(env.type !== 'creature' && { values: { find: editableRolls, editor: (words, kind, replace) => reopen(kind, words, replace) } }),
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
              {literal.token && <Button onClick={() => onChange(convertLiteral(text, literal))}>Convert to token</Button>}
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}
