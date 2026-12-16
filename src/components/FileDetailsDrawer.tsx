import { useEffect, useState } from 'react';
import {
  Download,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { STORAGE_BUCKET, supabase } from '../supabase.js';
import type { CloudFile } from '../types';
import {
  formatBytes,
  formatDateTime,
  getFriendlyMimeLabel,
  isPreviewableImage,
  isPreviewablePdf,
  isPreviewableVideo,
} from '../utils/fileHelpers';
import { FileTypeIcon } from './FileTypeIcon';

interface FileDetailsDrawerProps {
  file: CloudFile | null;
  onClose: () => void;
  onDownload: (file: CloudFile) => Promise<void>;
  onShare: (file: CloudFile) => void;
  onMoveToTrash: (file: CloudFile) => Promise<void>;
}

export function FileDetailsDrawer({
  file,
  onClose,
  onDownload,
  onShare,
  onMoveToTrash,
}: FileDetailsDrawerProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const canImage = file ? isPreviewableImage(file.mime_type, file.filename) : false;
  const canVideo = file ? isPreviewableVideo(file.mime_type, file.filename) : false;
  const canPdf = file ? isPreviewablePdf(file.mime_type, file.filename) : false;
  const hasInlinePreview = canImage || canVideo || canPdf;

  useEffect(() => {
    let active = true;
    setPreviewUrl(null);

    if (!file || !hasInlinePreview || !supabase) return;

    setPreviewLoading(true);
    supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(file.storage_path, 120)
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data?.signedUrl) {
          setPreviewUrl(data.signedUrl);
        }
        setPreviewLoading(false);
      });

    return () => {
      active = false;
    };
  }, [file, hasInlinePreview]);

  if (!file) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-details-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative glass-panel w-full max-w-md h-full p-6 flex flex-col overflow-y-auto rounded-none sm:rounded-l-3xl">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <FileTypeIcon
              mimeType={file.mime_type}
              filename={file.filename}
              size="md"
            />
            <div className="min-w-0">
              <h2
                id="file-details-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-white break-words"
              >
                {file.filename}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {formatBytes(file.file_size)} ·{' '}
                {getFriendlyMimeLabel(file.mime_type, file.filename)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl glass-surface flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasInlinePreview && (
          <div className="mt-5 rounded-2xl overflow-hidden glass-surface border border-slate-200/70 dark:border-slate-800/80">
            {previewLoading ? (
              <div className="h-52 animate-pulse bg-slate-200/60 dark:bg-slate-800/60" />
            ) : previewUrl ? (
              <>
                {canImage && (
                  <img
                    src={previewUrl}
                    alt={file.filename}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-72 object-contain bg-slate-950/5 dark:bg-slate-950/40"
                  />
                )}
                {canVideo && (
                  <video
                    src={previewUrl}
                    controls
                    className="w-full max-h-72 bg-black"
                  />
                )}
                {canPdf && (
                  <iframe
                    src={previewUrl}
                    title={file.filename}
                    className="w-full h-72 border-0"
                  />
                )}
              </>
            ) : (
              <div className="h-36 flex items-center justify-center text-xs text-slate-500">
                Preview unavailable
              </div>
            )}
          </div>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void onDownload(file)}
            className="h-10 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
          <button
            type="button"
            onClick={() => onShare(file)}
            className="h-10 rounded-xl glass-surface text-slate-800 dark:text-slate-100 hover:border-sky-400/70 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={() => void onMoveToTrash(file)}
            className="h-10 rounded-xl glass-surface text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Trash</span>
          </button>
        </div>

        <dl className="mt-6 space-y-3 text-xs border-t border-slate-200/70 dark:border-slate-800/80 pt-5">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Size</dt>
            <dd className="font-medium text-slate-900 dark:text-slate-100 tabular-nums text-right">
              {formatBytes(file.file_size)} ({file.file_size.toLocaleString()} bytes)
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">MIME Type</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-100 text-right break-all">
              {file.mime_type}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Uploaded</dt>
            <dd className="text-slate-900 dark:text-slate-100 tabular-nums text-right">
              {formatDateTime(file.created_at)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Last Updated</dt>
            <dd className="text-slate-900 dark:text-slate-100 tabular-nums text-right">
              {formatDateTime(file.updated_at)}
            </dd>
          </div>
          <div className="pt-2">
            <dt className="text-slate-500 dark:text-slate-400 mb-1">
              Private Storage Object Path
            </dt>
            <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300 glass-surface rounded-xl px-3 py-2 break-all">
              {STORAGE_BUCKET}/{file.storage_path}
            </dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
