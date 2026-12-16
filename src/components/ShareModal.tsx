import { useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Copy,
  Link2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { supabase } from '../supabase.js';
import type { CloudFile, FileShare } from '../types';
import {
  formatDateTime,
  formatRelativeTime,
  generateRandomShareToken,
  sha256Hex,
} from '../utils/fileHelpers';

interface ShareModalProps {
  file: CloudFile | null;
  userId: string;
  shares: FileShare[];
  onClose: () => void;
  onShareCreated: () => Promise<void> | void;
  onRevokeShare: (shareId: string) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const EXPIRY_OPTIONS = [
  { label: '1 hour', hours: 1 },
  { label: '24 hours', hours: 24 },
  { label: '7 days (Default)', hours: 24 * 7 },
  { label: '30 days', hours: 24 * 30 },
];

export function ShareModal({
  file,
  userId,
  shares,
  onClose,
  onShareCreated,
  onRevokeShare,
  onNotify,
}: ShareModalProps) {
  const [expiryHours, setExpiryHours] = useState<number>(24 * 7);
  const [creating, setCreating] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!file) return null;

  const fileShares = shares.filter((s) => s.file_id === file.id);

  const handleGenerateLink = async () => {
    if (!supabase || creating) return;
    setCreating(true);
    setCopied(false);

    try {
      const rawToken = generateRandomShareToken();
      const tokenHash = await sha256Hex(rawToken);
      const expiresAt = new Date(
        Date.now() + expiryHours * 60 * 60 * 1000
      ).toISOString();

      const { error } = await supabase.from('file_shares').insert({
        file_id: file.id,
        user_id: userId,
        token_hash: tokenHash,
        expires_at: expiresAt,
      });

      if (error) {
        onNotify('error', 'Could not create share link', error.message);
        return;
      }

      const url = `${window.location.origin}/s/${rawToken}`;
      setGeneratedUrl(url);
      onNotify(
        'success',
        'Share link generated',
        `Valid until ${formatDateTime(expiresAt)}`
      );
      await onShareCreated();
    } catch (err) {
      onNotify(
        'error',
        'Share link error',
        err instanceof Error ? err.message : 'Unable to generate token.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedUrl) return;
    try {
      await navigator.clipboard.writeText(generatedUrl);
      setCopied(true);
      onNotify('success', 'Link copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Clipboard blocked', 'Copy the link manually from the box.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="glass-panel w-full max-w-lg rounded-3xl p-6 sm:p-7 max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2
              id="share-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate"
            >
              Share “{file.filename}”
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Only a SHA-256 token hash is stored. Links expire automatically.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl glass-surface flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
            aria-label="Close share dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 overflow-y-auto pr-1">
          <div>
            <label
              htmlFor="share-expiry"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Link Expiration
            </label>
            <div className="grid grid-cols-2 gap-2">
              {EXPIRY_OPTIONS.map((option) => (
                <button
                  key={option.hours}
                  type="button"
                  onClick={() => setExpiryHours(option.hours)}
                  className={`h-10 px-3 rounded-xl text-xs font-medium transition-all text-left flex items-center gap-2 ${
                    expiryHours === option.hours
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'glass-surface text-slate-700 dark:text-slate-200 hover:border-sky-400/60'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{option.label}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateLink}
            disabled={creating}
            className="w-full h-11 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all flex items-center justify-center gap-2"
          >
            {creating ? (
              <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            ) : (
              <Link2 className="h-4 w-4" />
            )}
            <span>{creating ? 'Generating token...' : 'Generate Share Link'}</span>
          </button>

          {generatedUrl && (
            <div className="glass-surface rounded-2xl p-4 space-y-2.5">
              <p className="text-xs font-medium text-slate-900 dark:text-white">
                Copy this link now — for security, the raw token is never stored on the server.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={generatedUrl}
                  onFocus={(e) => e.target.select()}
                  className="flex-1 h-10 px-3 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-10 px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
            <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2.5">
              Existing Share Links ({fileShares.length})
            </h3>
            {fileShares.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No share links created for this file yet.
              </p>
            ) : (
              <div className="space-y-2">
                {fileShares.map((share) => {
                  const isRevoked = Boolean(share.revoked_at);
                  const isExpired =
                    new Date(share.expires_at).getTime() <= Date.now();
                  const statusLabel = isRevoked
                    ? 'Revoked'
                    : isExpired
                      ? 'Expired'
                      : 'Active';

                  return (
                    <div
                      key={share.id}
                      className="glass-surface rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {statusLabel}
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                            {isRevoked
                              ? `Revoked ${formatRelativeTime(share.revoked_at!)}`
                              : isExpired
                                ? `Expired ${formatRelativeTime(share.expires_at)}`
                                : `Expires ${formatRelativeTime(share.expires_at)}`}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                          Hash: {share.token_hash.slice(0, 14)}…
                        </p>
                      </div>

                      {!isRevoked && !isExpired && (
                        <button
                          type="button"
                          onClick={() => void onRevokeShare(share.id)}
                          className="h-8 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 shrink-0 transition-colors"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
