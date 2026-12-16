import { AlertTriangle, Cloud, Moon, Sun, Terminal } from 'lucide-react';
import type { ThemePreference } from '../types';

interface ConfigErrorScreenProps {
  error: string;
  theme: ThemePreference;
  onToggleTheme: () => void;
}

export function ConfigErrorScreen({ error, theme, onToggleTheme }: ConfigErrorScreenProps) {
  return (
    <div className="liquid-canvas min-h-screen text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="h-9 w-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
            <Cloud className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">
            Abhinav Cloud
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="h-10 w-10 rounded-xl glass-surface flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="glass-panel w-full max-w-xl rounded-3xl p-7 sm:p-9">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Supabase Configuration Required
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {error}
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl bg-slate-900 text-slate-100 dark:bg-slate-950/90 p-5 border border-slate-800">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400 mb-3">
              <Terminal className="h-3.5 w-3.5" />
              <span>Required environment variables</span>
            </div>
            <pre className="font-mono text-xs leading-relaxed overflow-x-auto text-sky-300">
{`VITE_SUPABASE_URL="https://mzbfapfdfgwznexbpuxb.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="your-supabase-publishable-key"`}
            </pre>
          </div>

          <div className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-medium text-slate-900 dark:text-slate-100">
              How to connect your Supabase project:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-sm">
              <li>
                Open Supabase Dashboard → Project Settings → API and copy your Project URL and Publishable (anon) key.
              </li>
              <li>
                Add <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">VITE_SUPABASE_PUBLISHABLE_KEY</code> to your{' '}
                <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">.env</code> file, AI Studio Secrets, or Netlify Build Environment Variables.
              </li>
              <li>
                Rebuild or reload the application. Never place a <code className="font-mono text-xs">service_role</code> key in frontend variables.
              </li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  );
}
