import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import {
  ALLOWED_OWNER_EMAIL,
  isAuthorizedOwnerEmail,
  supabase,
} from '../supabase.js';
import type { ThemePreference } from '../types';

export type AuthMode = 'signin' | 'register' | 'forgot' | 'recovery';

interface AuthViewProps {
  initialMode?: AuthMode;
  externalNotice?: string | null;
  theme: ThemePreference;
  onToggleTheme: () => void;
  onPasswordRecovered?: () => void;
}

export function AuthView({
  initialMode = 'signin',
  externalNotice = null,
  theme,
  onToggleTheme,
  onPasswordRecovered,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState(ALLOWED_OWNER_EMAIL ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(externalNotice);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || loading) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    const normalizedEmail = email.trim().toLowerCase();

    if (mode !== 'recovery') {
      if (!normalizedEmail || !normalizedEmail.includes('@')) {
        setErrorMsg('Enter a valid email address.');
        return;
      }
      if (!isAuthorizedOwnerEmail(normalizedEmail)) {
        setErrorMsg(
          `Private Vault: Access is restricted to ${ALLOWED_OWNER_EMAIL}.`
        );
        return;
      }
    }

    if (mode === 'signin') {
      if (!password) {
        setErrorMsg('Enter your password.');
        return;
      }
      setLoading(true);
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.user && !isAuthorizedOwnerEmail(data.user.email)) {
          await supabase.auth.signOut();
          setErrorMsg(
            `Private Vault: Access is restricted to ${ALLOWED_OWNER_EMAIL}.`
          );
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to sign in right now.'
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'register') {
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName.trim() || 'Abhinav',
            },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          setSuccessMsg('Account created and signed in.');
        } else {
          setSuccessMsg(
            'Account created. Check your inbox to confirm your email address, then sign in.'
          );
          setMode('signin');
          setPassword('');
          setConfirmPassword('');
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to create account.'
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(
          normalizedEmail,
          {
            redirectTo: `${window.location.origin}/reset-password`,
          }
        );
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        setSuccessMsg(
          'If an account exists for that email, a password reset link has been sent.'
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to send reset email.'
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'recovery') {
      if (password.length < 8) {
        setErrorMsg('New password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        setSuccessMsg('Password updated successfully.');
        onPasswordRecovered?.();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to update password.'
        );
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="liquid-canvas min-h-screen text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 py-4 max-w-6xl w-full mx-auto">
        <a
          href="/"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-xl"
        >
          <div className="h-9 w-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
            <Cloud className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">
            Abhinav Cloud
          </span>
        </a>

        <button
          type="button"
          onClick={onToggleTheme}
          className="h-10 px-3.5 rounded-xl glass-surface flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-4 w-4" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4" />
              <span>Dark</span>
            </>
          )}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="glass-panel w-full max-w-md rounded-3xl p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-300 mb-3">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {ALLOWED_OWNER_EMAIL
                ? 'Private Personal Cloud'
                : 'Encrypted Private Storage'}
            </span>
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
            {mode === 'signin' && 'Sign in to Abhinav Cloud'}
            {mode === 'register' && 'Create your owner account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'recovery' && 'Choose a new password'}
          </h1>

          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {mode === 'signin' &&
              'Access your private files, uploads, and expiring share links.'}
            {mode === 'register' &&
              'Set up your Supabase account to unlock your personal storage bucket.'}
            {mode === 'forgot' &&
              'We will send a password recovery link to your account email.'}
            {mode === 'recovery' &&
              'Enter a new password for your Abhinav Cloud account.'}
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 rounded-2xl bg-rose-500/10 border border-rose-500/25 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mt-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Abhinav"
                    className="w-full h-11 pl-10 pr-4 rounded-xl glass-surface text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
              </div>
            )}

            {mode !== 'recovery' && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    readOnly={Boolean(ALLOWED_OWNER_EMAIL)}
                    placeholder="you@example.com"
                    className={`w-full h-11 pl-10 pr-4 rounded-xl glass-surface text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/60 ${
                      ALLOWED_OWNER_EMAIL ? 'opacity-90 cursor-default' : ''
                    }`}
                  />
                </div>
                {ALLOWED_OWNER_EMAIL && (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    Restricted to authorized owner account.
                  </p>
                )}
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {mode === 'recovery' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={
                      mode === 'signin' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-10 pr-11 rounded-xl glass-surface text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'register' || mode === 'recovery') && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    className="w-full h-11 pl-10 pr-4 rounded-xl glass-surface text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/60"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] disabled:opacity-60 disabled:pointer-events-none text-white text-sm font-medium shadow-sm transition-all flex items-center justify-center gap-2"
            >
              {loading && (
                <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              )}
              <span>
                {mode === 'signin' && (loading ? 'Signing in...' : 'Sign In')}
                {mode === 'register' &&
                  (loading ? 'Creating account...' : 'Create Account')}
                {mode === 'forgot' &&
                  (loading ? 'Sending link...' : 'Send Reset Link')}
                {mode === 'recovery' &&
                  (loading ? 'Updating password...' : 'Update Password')}
              </span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            {mode === 'signin' && (
              <>
                <span>First time setting up?</span>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Create account
                </button>
              </>
            )}

            {(mode === 'register' || mode === 'forgot' || mode === 'recovery') && (
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="inline-flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to sign in</span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
