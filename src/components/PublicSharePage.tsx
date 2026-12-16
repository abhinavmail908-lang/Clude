import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Cloud,
  Download,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { supabase } from '../supabase.js';
import type { ThemePreference } from '../types';
import {
  formatBytes,
  formatDateTime,
  formatRelativeTime,
  getFriendlyMimeLabel,
} from '../utils/fileHelpers';
import { FileTypeIcon } from './FileTypeIcon';

interface SharedFileMeta {
  filename: string;
  file_size: number;
  mime_type: string;
  expires_at: string;
  created_at: string;
}

interface PublicSharePageProps {
  token: string;
  theme: ThemePreference;
  onToggleTheme: () => void;
}

export function PublicSharePage({
  token,
  theme,
  onToggleTheme,
}: PublicSharePageProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [fileMeta, setFileMeta] = useState<SharedFileMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorCode, setErrorCode] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function inspectShare() {
      if (!supabase) {
        if (active) {
          setStatus('error');
          setErrorMsg('Supabase client is not configured.');
        }
        return;
      }

      setStatus('loading');
      setErrorMsg('');

      try {
        const { data, error } = await supabase.functions.invoke('resolve-share', {
          body: { token, action: 'inspect' },
        });

        if (!active) return;

        if (error) {
          // Extract JSON error details when available from FunctionsHttpError
          let parsedMessage = error.message || 'Unable to validate this share link.';
          let parsedCode = '';
          const context = (error as { context?: Response }).context;
          if (context && typeof context.json === 'function') {
            try {
              const body = await context.json();
              if (body?.error) parsedMessage = body.error;
              if (body?.code) parsedCode = body.code;
            } catch {
              // ignore non-JSON body
            }
          }
          setStatus('error');
          setErrorCode(parsedCode);
          setErrorMsg(parsedMessage);
          return;
        }

        if (!data?.valid || !data?.file) {
          setStatus('error');
          setErrorCode(data?.code || 'not_found');
          setErrorMsg(data?.error || 'This share link is invalid or unavailable.');
          return;
        }

        setFileMeta(data.file);
        setStatus('ready');
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Network error while verifying the share link.'
        );
      }
    }

    void inspectShare();
    return () => {
      active = false;
    };
  }, [token]);

  const handleDownload = async () => {
    if (!supabase || downloading) return;
    setDownloading(true);
    setDownloadFeedback(null);

    try {
      const { data, error } = await supabase.functions.invoke('resolve-share', {
        body: { token, action: 'download' },
      });

      if (error || !data?.downloadUrl) {
        let message = error?.message || 'Unable to generate download link.';
        const context = (error as { context?: Response } | null)?.context;
        if (context && typeof context.json === 'function') {
          try {
            const body = await context.json();
            if (body?.error) message = body.error;
          } catch {
            // ignore
          }
        }
        setStatus('error');
        setErrorMsg(message);
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = data.downloadUrl;
      anchor.download = data.file?.filename || 'download';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setDownloadFeedback(
        'Your short-lived download link has started. Links stay valid for 60 seconds.'
      );
    } catch (err) {
      setDownloadFeedback(
        err instanceof Error ? err.message : 'Download failed. Please retry.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="liquid-canvas min-h-screen text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-8 px-6 py-4 max-w-5xl w-full mx-auto">
        <a
          href="/"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <div className="h-9 w-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
            <Cloud className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">
            Abhinav Cloud
          </span>
        </a>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-10 w-10 rounded-xl glass-surface flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <a
            href="/"
            className="h-10 px-4 rounded-xl glass-surface text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white flex items-center whitespace-nowrap shrink-0 transition-colors"
          >
            Owner Sign In
          </a>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="glass-panel w-full max-w-lg rounded-3xl p-6 sm:p-8">
          {status === 'loading' && (
            <div className="space-y-5 animate-pulse">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-slate-200/80 dark:bg-slate-800" />
                <div className="flex-1 space-y-2">
                  <div className="h-5 w-3/4 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
                  <div className="h-3.5 w-1/2 rounded-lg bg-slate-200/70 dark:bg-slate-800/70" />
                </div>
              </div>
              <div className="h-11 w-full rounded-xl bg-slate-200/80 dark:bg-slate-800" />
            </div>
          )}

          {status === 'error' && (
            <div className="text-center py-4">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                {errorCode === 'revoked' || errorCode === 'expired' ? (
                  <Lock className="h-7 w-7" />
                ) : (
                  <AlertTriangle className="h-7 w-7" />
                )}
              </div>
              <h1 className="mt-4 font-display text-xl font-semibold text-slate-900 dark:text-white">
                {errorCode === 'revoked'
                  ? 'Share Link Revoked'
                  : errorCode === 'expired'
                    ? 'Share Link Expired'
                    : 'File Unavailable'}
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
                {errorMsg}
              </p>
              <a
                href="/"
                className="mt-6 inline-flex h-10 px-5 items-center justify-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity"
              >
                Go to Abhinav Cloud
              </a>
            </div>
          )}

          {status === 'ready' && fileMeta && (
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-sky-700 dark:text-sky-300 mb-4">
                <ShieldCheck className="h-4 w-4" />
                <span>Verified Private Share</span>
              </div>

              <div className="flex items-start gap-4">
                <FileTypeIcon
                  mimeType={fileMeta.mime_type}
                  filename={fileMeta.filename}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <h1 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white break-words">
                    {fileMeta.filename}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{formatBytes(fileMeta.file_size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {getFriendlyMimeLabel(
                        fileMeta.mime_type,
                        fileMeta.filename
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="glass-surface rounded-2xl px-4 py-3">
                  <span className="text-slate-500 dark:text-slate-400 block">
                    Shared
                  </span>
                  <span className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 block tabular-nums">
                    {formatDateTime(fileMeta.created_at)}
                  </span>
                </div>
                <div className="glass-surface rounded-2xl px-4 py-3">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Expires</span>
                  </span>
                  <span className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 block tabular-nums">
                    {formatRelativeTime(fileMeta.expires_at)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="mt-6 w-full h-12 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all flex items-center justify-center gap-2"
              >
                {downloading ? (
                  <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{downloading ? 'Preparing download...' : 'Download File'}</span>
              </button>

              {downloadFeedback && (
                <p className="mt-3 text-xs text-center text-slate-600 dark:text-slate-300">
                  {downloadFeedback}
                </p>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
