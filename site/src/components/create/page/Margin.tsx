// The page form's margin (docs/site/create.md#page-forms): four panels beside the sheet (or below
// it on a phone) — Problems, Entry (summary, author, description), Rules data, and Nearest.
import type { ComponentChildren } from 'preact';
import type { Issue } from '#lib/check/index.ts';
import type { Draft } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import Button from '#site/components/shared/Button.tsx';
import Count from '#site/components/shared/Count.tsx';
import { problemText } from '#site/components/create/problem-text.ts';
import AuthorField, { type AuthorFieldProps } from '../AuthorField.tsx';
import EditText from './EditText.tsx';

export interface MarginProps {
  draft: Draft;
  onChange: (draft: Draft) => void;
  author: string;
  /** The signed-in profile, whose username is the author, read-only. */
  user?: AuthorFieldProps['user'];
  onAuthorChange: (author: string) => void;
  /** Errors and warnings, each with the words to show when the message alone doesn't give them. */
  problems: readonly (Issue & { text?: string })[];
  onProblemClick: (issue: Issue) => void;
  /** Optional Rules data (or Stat blocks) panel from the form module's `margin` component. */
  rulesData?: ComponentChildren;
  /** Heading for the `rulesData` panel; defaults to "Rules data". */
  rulesDataTitle?: string;
  /** Optional list of margin panels when a form has more than one. */
  panels?: { id: string; title: string; content: ComponentChildren }[];
  /** The form module's own fields in the Entry panel. */
  entryFields?: ComponentChildren;
  /** The sheet edits the description, so the Entry panel doesn't. */
  descriptionOnSheet?: boolean;
  /** Optional Nearest panel (the Neighbours strip). */
  neighbours?: ComponentChildren;
}

export default function Margin({ draft, onChange, author, user, onAuthorChange, problems, onProblemClick, rulesData, rulesDataTitle = 'Rules data', panels, entryFields, descriptionOnSheet, neighbours }: MarginProps) {
  const errors = problems.filter((issue) => issue.level === 'error');
  const notes = problems.filter((issue) => issue.level === 'warning');
  const list = (issues: typeof errors, labelledBy?: string) => (
    <ul class="page-margin__problems" aria-labelledby={labelledBy}>
      {issues.map((issue, index) => (
        <li key={index} data-level={issue.level}>
          <Button variant="link" class="page-margin__problem" onClick={() => onProblemClick(issue)}>
            {issue.text ?? problemText(issue.message)}
          </Button>
        </li>
      ))}
    </ul>
  );
  return (
    <aside class="page-margin" aria-label="Entry margin">
      <section class="page-margin__panel" aria-labelledby="page-margin-problems">
        <h2 class="page-margin__heading" id="page-margin-problems">
          Problems <Count value={errors.length} />
        </h2>
        <div class="page-margin__problems-box">
          {errors.length === 0 ? <p class="page-margin__empty">No problems.</p> : list(errors)}
          {notes.length > 0 && (
            <>
              <h3 class="page-margin__heading" id="page-margin-notes">
                Notes <Count value={notes.length} variant="plain" />
              </h3>
              {list(notes, 'page-margin-notes')}
            </>
          )}
        </div>
      </section>

      <section class="page-margin__panel" aria-labelledby="page-margin-entry">
        <h2 class="page-margin__heading" id="page-margin-entry">Entry</h2>
        <div class="page-margin__fields">
          <div class="page-margin__field">
            <span class="page-field__label" aria-hidden="true">Summary</span>
            <EditText
              label="Summary"
              wrap
              path="summary"
              value={draft.summary}
              placeholder="One-line summary"
              onChange={(summary) => onChange({ ...draft, summary: summary ?? '' })}
            />
          </div>
          <AuthorField user={user ?? null} guestAuthor={author} onInput={onAuthorChange} path="author" />
          {entryFields}
          {!descriptionOnSheet && (
            <div class="page-margin__field">
              <EditText
                label="Description"
                path="description"
                prose
                lore
                value={draft.description}
                onChange={(description) => onChange({ ...draft, ...(description !== undefined ? { description } : { description: undefined }) })}
              />
            </div>
          )}
        </div>
      </section>

      {rulesData && (
        <section class="page-margin__panel" aria-labelledby="page-margin-rules">
          <h2 class="page-margin__heading" id="page-margin-rules">{rulesDataTitle}</h2>
          {rulesData}
        </section>
      )}

      {panels?.map((panel) => (
        <section key={panel.id} class="page-margin__panel" aria-labelledby={`page-margin-${panel.id}`}>
          <h2 class="page-margin__heading" id={`page-margin-${panel.id}`}>{panel.title}</h2>
          {panel.content}
        </section>
      ))}

      {neighbours && (
        <section class="page-margin__panel" aria-labelledby="page-margin-nearest">
          <h2 class="page-margin__heading" id="page-margin-nearest">Nearest</h2>
          {neighbours}
        </section>
      )}
    </aside>
  );
}
