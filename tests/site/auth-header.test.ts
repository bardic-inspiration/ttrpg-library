// @vitest-environment happy-dom
// Account menu, authentication dialog, and mobile drawer account controls.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DrawerAccount from '#site/components/auth/DrawerAccount.tsx';
import HeaderActions from '#site/components/header/HeaderActions.tsx';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { readCollection, resetPageCollection, setCollected } from '#site/lib/collection/store.ts';
import { initDrawer } from '#site/lib/shell/drawer.ts';

const BASE = '/ttrpg-library/';
let root: HTMLDivElement | null = null;

function mount(): HTMLDivElement {
  root = document.createElement('div');
  document.body.append(root);
  return root;
}

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
  resetPageCollection();
});

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = null;
  }
  document.body.innerHTML = '';
});

describe('HeaderActions account menu and AuthDialog', () => {
  it('opens the sign-in dialog, validates credentials, and signs in', async () => {
    const container = mount();
    await act(async () => {
      render(h(HeaderActions, { base: BASE, ready: true }), container);
    });

    const signInBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Sign in'),
    );
    expect(signInBtn).toBeDefined();

    await act(async () => {
      signInBtn!.click();
    });

    const dialog = container.querySelector<HTMLDialogElement>('#auth-dialog');
    expect(dialog?.open).toBe(true);

    const userInput = dialog!.querySelector<HTMLInputElement>('#auth-username')!;
    const passInput = dialog!.querySelector<HTMLInputElement>('#auth-password')!;

    await act(async () => {
      userInput.value = 'pip';
      userInput.dispatchEvent(new Event('input', { bubbles: true }));
      passInput.value = 'wrong';
      passInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const submitBtn = [...dialog!.querySelectorAll('button')].find(
      (b) => b.classList.contains('button--primary') && b.textContent?.includes('Sign in'),
    );
    await act(async () => {
      submitBtn!.click();
    });

    expect(dialog!.querySelector('[role="alert"]')?.textContent).toContain('Incorrect');
    expect(dialog?.open).toBe(true);

    await act(async () => {
      passInput.value = 'demo';
      passInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      submitBtn!.click();
    });

    expect(dialog?.open).toBe(false);
    expect(getAuthProvider().getSessionSync()?.user.username).toBe('pip');
    expect(container.querySelector('.account-trigger__name')?.textContent).toBe('Pip Goodbarrel');
  });

  it('creates an account and optionally copies the guest Collection into it', async () => {
    setCollected('dnd-5e-2024/spell/fireball', true);

    const container = mount();
    await act(async () => {
      render(h(HeaderActions, { base: BASE, ready: true }), container);
    });

    await act(async () => {
      openAuthDialog({ mode: 'signup' });
    });

    const dialog = container.querySelector<HTMLDialogElement>('#auth-dialog')!;
    expect(dialog.open).toBe(true);

    const userInput = dialog.querySelector<HTMLInputElement>('#auth-username')!;
    const passInput = dialog.querySelector<HTMLInputElement>('#auth-password')!;
    const copyBox = dialog.querySelector<HTMLInputElement>('#auth-copy-guest')!;
    expect(copyBox).not.toBeNull();

    await act(async () => {
      userInput.value = 'lyra';
      userInput.dispatchEvent(new Event('input', { bubbles: true }));
      passInput.value = 'secret';
      passInput.dispatchEvent(new Event('input', { bubbles: true }));
      copyBox.checked = true;
      copyBox.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const createBtn = [...dialog.querySelectorAll('button')].find(
      (b) => b.classList.contains('button--primary') && b.textContent?.includes('Create account'),
    );
    await act(async () => {
      createBtn!.click();
    });

    expect(dialog.open).toBe(false);
    expect(getAuthProvider().getSessionSync()?.user.username).toBe('lyra');
    expect(readCollection()).toEqual(['dnd-5e-2024/spell/fireball']);
  });

  it('switches profiles and signs out from the account menu popover', async () => {
    await getAuthProvider().switchProfile!('demo-user');

    const container = mount();
    await act(async () => {
      render(h(HeaderActions, { base: BASE, ready: true }), container);
    });

    const trigger = container.querySelector<HTMLButtonElement>('.account-trigger')!;
    await act(async () => {
      trigger.click();
    });

    const switchBtn = [...container.querySelectorAll<HTMLButtonElement>('.account-popover__switch-btn')].find((b) =>
      b.textContent?.includes('The Archivist'),
    );
    expect(switchBtn).toBeDefined();

    await act(async () => {
      switchBtn!.click();
    });
    expect(getAuthProvider().getSessionSync()?.user.role).toBe('admin');

    await act(async () => {
      container.querySelector<HTMLButtonElement>('.account-trigger')!.click();
    });
    const signOutBtn = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Sign out');
    await act(async () => {
      signOutBtn!.click();
    });

    expect(getAuthProvider().getSessionSync()).toBeNull();
  });
});

describe('DrawerAccount and mobile drawer integration', () => {
  it('closes the mobile contents drawer when opening the auth dialog', async () => {
    const shell = document.createElement('div');
    const contents = document.createElement('nav');
    contents.id = 'contents';
    const scrim = document.createElement('div');
    const main = document.createElement('div');
    const menuBtn = document.createElement('button');
    shell.append(contents, scrim, main, menuBtn);
    document.body.append(shell);

    const teardown = initDrawer({ shell, button: menuBtn, contents, scrim, main });
    await act(async () => {
      render(h(DrawerAccount, { base: BASE }), contents);
    });

    menuBtn.click();
    expect(contents.hasAttribute('data-open')).toBe(true);
    expect(main.inert).toBe(true);

    const signInBtn = [...contents.querySelectorAll('button')].find((b) => b.textContent?.includes('Sign in'));
    expect(signInBtn).toBeDefined();
    await act(async () => {
      signInBtn!.click();
    });

    expect(contents.hasAttribute('data-open')).toBe(false);
    expect(main.inert).toBe(false);

    teardown();
  });
});
