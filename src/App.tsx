import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AuthView } from './components/AuthView';
import { ConfigErrorScreen } from './components/ConfigErrorScreen';
import { Dashboard } from './components/Dashboard';
import { PublicSharePage } from './components/PublicSharePage';
import { ToastContainer } from './components/ToastContainer';
import {
  ALLOWED_OWNER_EMAIL,
  isAuthorizedOwnerEmail,
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from './supabase.js';
import type { ThemePreference, ToastMessage } from './types';

function readInitialTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem('abhinav_cloud_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function getShareTokenFromPath(): string | null {
  const match = window.location.pathname.match(/^\/s\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function isRecoveryUrl(): boolean {
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  return (
    window.location.pathname === '/reset-password' ||
    hash.includes('type=recovery') ||
    search.includes('type=recovery')
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemePreference>(readInitialTheme);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseConfigured);
  const [recoveryMode, setRecoveryMode] = useState<boolean>(isRecoveryUrl);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const shareToken = useMemo(() => getShareTokenFromPath(), []);

  useEffect(() => {
    try {
      localStorage.setItem('abhinav_cloud_theme', theme);
    } catch {
      // ignore storage errors
    }

    const root = document.documentElement;
    const apply = (isDark: boolean) => {
      root.classList.toggle('dark', isDark);
    };

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches);
      const listener = (e: MediaQueryListEvent) => apply(e.matches);
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }

    apply(theme === 'dark');
    return undefined;
  }, [theme]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      setAuthReady(true);
      return;
    }

    let mounted = true;

    client.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthNotice(error.message);
        setSession(null);
        setAuthReady(true);
        return;
      }

      const activeSession = data.session;
      if (activeSession?.user && !isAuthorizedOwnerEmail(activeSession.user.email)) {
        await client.auth.signOut();
        if (!mounted) return;
        setSession(null);
        setAuthNotice(
          `Private Vault: Access is restricted to ${ALLOWED_OWNER_EMAIL}.`
        );
      } else {
        setSession(activeSession);
      }
      setAuthReady(true);
    });

    const { data: authListener } = client.auth.onAuthStateChange(
      async (event, nextSession) => {
        if (!mounted) return;

        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryMode(true);
        }

        if (nextSession?.user && !isAuthorizedOwnerEmail(nextSession.user.email)) {
          await client.auth.signOut();
          if (!mounted) return;
          setSession(null);
          setAuthNotice(
            `Private Vault: Access is restricted to ${ALLOWED_OWNER_EMAIL}.`
          );
          return;
        }

        setSession(nextSession);
        setAuthReady(true);
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setRecoveryMode(false);
    notify('info', 'Signed out');
  };

  if (!isSupabaseConfigured || supabaseConfigError) {
    return (
      <ConfigErrorScreen
        error={supabaseConfigError || 'Supabase configuration is invalid.'}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (shareToken) {
    return (
      <>
        <PublicSharePage
          token={shareToken}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="liquid-canvas min-h-screen flex items-center justify-center p-6">
        <div className="glass-panel rounded-3xl px-6 py-5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200">
          <span className="h-4 w-4 rounded-full border-2 border-sky-500/30 border-t-sky-600 animate-spin" />
          <span>Connecting to Abhinav Cloud...</span>
        </div>
      </div>
    );
  }

  if (recoveryMode || !session?.user) {
    return (
      <>
        <AuthView
          initialMode={recoveryMode ? 'recovery' : 'signin'}
          externalNotice={authNotice}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onPasswordRecovered={() => {
            setRecoveryMode(false);
            window.history.replaceState({}, '', '/');
            notify('success', 'Password updated', 'You are signed in.');
          }}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <Dashboard
        user={session.user}
        theme={theme}
        onChangeTheme={setTheme}
        onSignOut={handleSignOut}
        onNotify={notify}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
