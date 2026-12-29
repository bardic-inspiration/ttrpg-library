// Sign In / Create Account modal dialog (built on the shared Dialog, PanelHead, Segmented,
// Checkbox, Button, and Tag components). Supports local unencrypted sign-in, account creation
// with optional Guest Collection copy, and one-click switching between local test profiles.
import { useEffect, useRef, useState } from 'preact/hooks';
import { roleLabel } from '#site/lib/auth/permissions.ts';
import type { AuthDialogMode } from '#site/lib/auth/dialog-event.ts';
import { isReservedUsername, profileInitials, USER_ROLES, type AuthErrorCode, type UserRole } from '#site/lib/auth/types.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { copyGuestCollectionToUser, readGuestCollection } from '#site/lib/collection/store.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import Button from '#site/components/shared/Button.tsx';
import { Checkbox, Segmented } from '#site/components/shared/Controls.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import PanelHead from '#site/components/shared/PanelHead.tsx';
import Tag from '#site/components/shared/Tag.tsx';
import './auth.css';

interface AuthIssue {
  field?: 'username' | 'password' | 'credentials';
  message: string;
}

function authIssue(code: AuthErrorCode, username: string): AuthIssue {
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return { field: 'credentials', message: 'Incorrect username or password.' };
    case 'USERNAME_TAKEN':
      return { field: 'username', message: 'That username is already taken.' };
    case 'INVALID_USERNAME':
      return {
        field: 'username',
        message: isReservedUsername(username)
          ? 'That username is reserved.'
          : 'Use 2–32 letters, numbers, hyphens or underscores, starting with a letter or number.',
      };
    case 'INVALID_PASSWORD':
      return { field: 'password', message: 'Password must be at least 3 characters.' };
    case 'NOT_SIGNED_IN':
      return { message: 'Sign in to continue.' };
    case 'USER_NOT_FOUND':
      return { message: 'That profile could not be found.' };
  }
}

export interface AuthDialogProps {
  open: boolean;
  initialMode?: AuthDialogMode;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null | undefined;
}

export default function AuthDialog({ open, initialMode = 'signin', onClose, returnFocus }: AuthDialogProps) {
  const { user, profiles, isLocalScaffold, signIn, signUp, switchProfile } = useAuth();
  const [mode, setMode] = useState<AuthDialogMode>(initialMode);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [copyGuest, setCopyGuest] = useState(false);
  const [guestCount, setGuestCount] = useState(0);
  const usernameField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<AuthIssue | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    usernameField.current?.focus();
    setMode(initialMode);
    setUsername('');
    setDisplayName('');
    setPassword('');
    setRole('user');
    setCopyGuest(false);
    setError(null);
    setGuestCount(readGuestCollection().length);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || !error?.field) return;
    const field = error.field === 'password' ? passwordField : usernameField;
    field.current?.focus();
  }, [error]);

  const errorProps = (field: 'username' | 'password') =>
    error?.field === field || error?.field === 'credentials'
      ? { 'aria-invalid': true, 'aria-describedby': 'auth-error' }
      : {};

  const handleSubmit = async (event?: Event) => {
    event?.preventDefault();
    if (busy) return;
    if (!username.trim()) {
      setError({ field: 'username', message: 'Enter a username.' });
      return;
    }
    if (!password) {
      setError({ field: 'password', message: 'Enter a password.' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') {
        const result = await signIn({ username, password });
        if (!result.ok) {
          setError(authIssue(result.code, username));
          return;
        }
        showToast(`Signed in as ${result.value.displayName}`);
        onClose();
        return;
      }

      const result = await signUp({
        username,
        password,
        displayName,
        role: isLocalScaffold ? role : 'user',
      });
      if (!result.ok) {
        setError(authIssue(result.code, username));
        return;
      }
      if (copyGuest) copyGuestCollectionToUser(result.value.id);
      showToast(`Created account for ${result.value.displayName}`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSwitch = async (userId: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await switchProfile(userId);
      if (!result.ok) {
        setError(authIssue(result.code, username));
        return;
      }
      showToast(`Signed in as ${result.value.displayName}`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      id="auth-dialog"
      class="auth-dialog"
      placement="center"
      labelledBy="auth-dialog-title"
      open={open}
      onClose={onClose}
      returnFocus={returnFocus}
    >
      <div class="auth-dialog__sheet">
        <PanelHead
          eyebrow="Account"
          title={mode === 'signin' ? 'Sign in' : 'Create account'}
          titleId="auth-dialog-title"
          onClose={onClose}
        />

        {isLocalScaffold && (
          <p class="auth-dialog__notice">
            Local preview scaffold: accounts and passwords are stored unencrypted in this browser to test profile
            partitioning. Do not use a real password.
          </p>
        )}

        <Segmented<AuthDialogMode>
          label="Account mode"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setError(null);
          }}
          options={[
            { value: 'signin', children: 'Sign in' },
            { value: 'signup', children: 'Create account' },
          ]}
        />

        <form class="auth-form" onInput={() => setError(null)} onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div class="auth-field">
            <label class="auth-field__label" for="auth-username">
              Username
            </label>
            <input
              ref={usernameField}
              id="auth-username"
              autofocus
              {...errorProps('username')}
              class="auth-field__input"
              type="text"
              autocomplete="username"
              value={username}
              onInput={(event) => setUsername((event.currentTarget as HTMLInputElement).value)}
              placeholder="e.g. pip"
              required
            />
          </div>

          {mode === 'signup' && (
            <div class="auth-field">
              <label class="auth-field__label" for="auth-display-name">
                Display name
              </label>
              <input
                id="auth-display-name"
                class="auth-field__input"
                type="text"
                autocomplete="name"
                value={displayName}
                onInput={(event) => setDisplayName((event.currentTarget as HTMLInputElement).value)}
                placeholder="Optional (defaults to username)"
              />
            </div>
          )}

          <div class="auth-field">
            <label class="auth-field__label" for="auth-password">
              Password
            </label>
            <input
              ref={passwordField}
              id="auth-password"
              {...errorProps('password')}
              class="auth-field__input"
              type="password"
              autocomplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onInput={(event) => setPassword((event.currentTarget as HTMLInputElement).value)}
              placeholder={mode === 'signin' ? 'Demo accounts use "demo"' : 'At least 3 characters'}
              required
            />
          </div>

          {mode === 'signup' && isLocalScaffold && (
            <div class="auth-field">
              <span class="auth-field__label">Profile tier</span>
              <Segmented<UserRole>
                label="Profile tier"
                value={role}
                onChange={setRole}
                options={USER_ROLES.map((r) => ({ value: r, children: roleLabel(r) }))}
              />
            </div>
          )}

          {mode === 'signup' && guestCount > 0 && (
            <div class="auth-field__checkbox">
              <Checkbox id="auth-copy-guest" checked={copyGuest} onChange={setCopyGuest}>
                Copy my current Guest collection ({guestCount} {guestCount === 1 ? 'entry' : 'entries'})
              </Checkbox>
            </div>
          )}

          {error && (
            <p class="auth-form__error" id="auth-error" role="alert">
              {error.message}
            </p>
          )}

          <input type="submit" hidden />
          <div class="auth-form__submit">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void handleSubmit()}>
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </Button>
          </div>
        </form>

        {isLocalScaffold && profiles.length > 0 && (
          <section class="auth-quick" aria-label="Quick-switch test profiles">
            <p class="label">Quick-switch test profiles</p>
            <ul class="auth-quick__list">
              {profiles.map((profile) => (
                <li key={profile.id}>
                  <Button
                    variant="secondary"
                    class="auth-quick__btn"
                    disabled={busy || user?.id === profile.id}
                    onClick={() => void handleQuickSwitch(profile.id)}
                  >
                    <span class="auth-quick__who">
                      <span class="account-avatar" aria-hidden="true">
                        {profileInitials(profile)}
                      </span>
                      <span class="auth-quick__name">
                        {profile.displayName} (@{profile.username})
                      </span>
                    </span>
                    <Tag variant="badge" text={roleLabel(profile.role)} />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Dialog>
  );
}
