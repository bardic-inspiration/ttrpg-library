// A prose field of a create form (docs/site/create.md#the-editor-in-the-forms): the rules-text editor with the library and the ruleset behind
// it, and under it what the validator would say as the author types: the blocklist, a literal number a token replaces, a bad token,
// and a slot still to fill.
import { useContext } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import RulesTextEditor, { SLOT } from '#site/components/shared/RulesTextEditor.tsx';
import { blocklistMessages, convertLiteral, literalsIn, tokenErrors } from '#site/lib/create/editor-support.ts';
import { EditorEnvContext } from './editor-env.ts';

export interface RulesFieldProps {
  label: string;
  hint?: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Lore and flavor, not rules text: no tokens, no literal-number check. */
  lore?: boolean;
}

export default function RulesField({ label, hint, value, onChange, lore }: RulesFieldProps) {
  const env = useContext(EditorEnvContext);
  const text = value ?? '';
  const rules = env?.type === 'creature' && !lore;
  const literals = rules && env?.tables ? literalsIn(text, env.derived, env.tables) : [];
  const notes = [
    ...blocklistMessages(text, env?.blocklist).map((message) => ({ level: 'error', message })),
    ...(rules && env?.tables ? tokenErrors(text, env.tables).map((message) => ({ level: 'error', message })) : []),
    ...(SLOT.test(text) ? [{ level: 'warning', message: 'A ‹slot› is still to fill; Tab moves to the next one' }] : []),
  ];
  return (
    <div class="create-field create-field--prose" role="group" aria-label={label}>
      <span class="create-field__label">{label}</span>
      <div class="create-field__body">
      <RulesTextEditor
        label={label}
        value={text}
        onChange={(next) => onChange(next === '' ? undefined : next)}
        {...(env && {
          refs: env.refs,
          refLabel: env.refLabel,
          mentions: env.mentions,
          snippets: env.snippets,
          ...(rules && env.tokenText && { tokenText: env.tokenText, tokens: env.tokens }),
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
              {literal.message}
              {literal.token && <Button onClick={() => onChange(convertLiteral(text, literal))}>Convert to token</Button>}
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
}
