// @vitest-environment happy-dom
// Which profile an open create page may write its draft into (docs/site/create.md#saving).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { watchDraftOwner } from '#site/lib/create/draft-owner.ts';

let owner: ReturnType<typeof watchDraftOwner>;
const as = async (id: string | null) => {
  if (id === null) await getAuthProvider().signOut();
  else await getAuthProvider().switchProfile!(id);
};

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
});
afterEach(() => owner.stop());

describe('the draft’s owner', () => {
  it('stays the profile the draft was opened under', async () => {
    await as('demo-user');
    owner = watchDraftOwner();
    expect(owner.active()).toBe(true);
    await as(null);
    expect(owner.active()).toBe(false);
    await as('demo-moderator');
    expect(owner.active()).toBe(false);
    await as('demo-user');
    expect(owner.active()).toBe(true);
  });

  it('follows a guest who signs in, as their drafts do, and then stays', async () => {
    owner = watchDraftOwner();
    expect(owner.active()).toBe(true);
    await as('demo-user');
    expect(owner.active()).toBe(true);
    await as(null);
    expect(owner.active()).toBe(false);
  });
});
