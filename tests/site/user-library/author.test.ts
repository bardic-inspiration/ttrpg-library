// @vitest-environment happy-dom
// The Author field and reserved usernames (docs/site/create.md#saving, docs/site/auth.md).
import { h, render } from 'preact';
import { describe, expect, it } from 'vitest';
import AuthorField, { authorFor } from '#site/components/create/AuthorField.tsx';
import { createLocalAuthProvider } from '#site/lib/auth/local-provider.ts';
import type { StorageBackend } from '#site/lib/auth/types.ts';

function memory(): StorageBackend {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

describe('Author field', () => {
  it('is the username and read-only when signed in', () => {
    const root = document.createElement('div');
    render(h(AuthorField, { user: { username: 'mira' }, guestAuthor: 'Someone', onInput: () => {} }), root);
    const input = root.querySelector('input')!;
    expect(input.value).toBe('mira');
    expect(input.readOnly).toBe(true);
    expect(root.textContent).toContain('Your username');
    expect(authorFor({ username: 'mira' }, 'Someone')).toBe('mira');
  });

  it('is free text for a guest', () => {
    const root = document.createElement('div');
    const typed: string[] = [];
    render(h(AuthorField, { user: null, guestAuthor: 'Someone', onInput: (v: string) => typed.push(v) }), root);
    const input = root.querySelector('input')!;
    expect(input.readOnly).toBe(false);
    input.value = 'Other';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(typed).toEqual(['Other']);
    expect(authorFor(null, 'Someone')).toBe('Someone');
  });
});

describe('reserved usernames', () => {
  it.each(['homebrew', 'Publisher', 'HOMEBREW'])('refuses %s at sign-up', async (username) => {
    const result = await createLocalAuthProvider(memory()).signUp({ username, password: 'secret' });
    expect(result).toEqual({ ok: false, code: 'INVALID_USERNAME' });
  });
});
