import { useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  History,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import {
  MAX_FILE_SIZE_BYTES,
  STORAGE_BUCKET,
  supabase,
  supabasePublishableKey,
  supabaseUrl,
} from '../supabase.js';
import type { UploadItem } from '../types';
import {
  formatBytes,
  resolveUniqueDisplayFilename,
  sanitizeStorageFilename,
} from '../utils/fileHelpers';

interface UploadModalProps {
  isOpen: boolean;
  userId: string;
  existingFilenames: string[];
  uploadHistory: UploadItem[];
  onUpdateUploadHistory: React.Dispatch<React.SetStateAction<UploadItem[]>>;
  onClose: () => void;
  onUploadComplete: () => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function UploadModal({
  isOpen,
  userId,
  existingFilenames,
  uploadHistory,
  onUpdateUploadHistory,
  onClose,
  onUploadComplete,
  onNotify,
}: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const updateItem = (id: string, patch: Partial<UploadItem>) => {
    onUpdateUploadHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const uploadSingleFile = async (item: UploadItem) => {
    if (!supabase) return;

    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (sessionErr || !accessToken) {
      updateItem(item.id, {
        status: 'error',
        error: 'Your session expired. Sign in again to upload files.',
      });
      onNotify('error', 'Session expired', 'Please sign in again before uploading.');
      return;
    }

    const safeFileName = sanitizeStorageFilename(item.displayFilename);
    const storagePath = `${userId}/${item.id}/${safeFileName}`;
    const encodedPath = storagePath
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    const xhr = new XMLHttpRequest();
    let aborted = false;

    updateItem(item.id, {
      status: 'uploading',
      progress: 0,
      error: undefined,
      abortController: () => {
        aborted = true;
        xhr.abort();
      },
    });

    const uploadResult = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
          updateItem(item.id, {
            progress: pct,
            loadedBytes: event.loaded,
            totalBytes: event.total,
          });
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ ok: true });
        } else {
          let message = `Upload failed (${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (parsed?.message) message = parsed.message;
            else if (parsed?.error) message = parsed.error;
          } catch {
            // ignore non-JSON body
          }
          resolve({ ok: false, error: message });
        }
      });

      xhr.addEventListener('error', () => {
        resolve({ ok: false, error: 'Network error during file transfer.' });
      });

      xhr.addEventListener('abort', () => {
        resolve({ ok: false, error: 'Upload cancelled.' });
      });

      const formData = new FormData();
      formData.append('cacheControl', '3600');
      formData.append('', item.file);

      xhr.open(
        'POST',
        `${supabaseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodedPath}`
      );
      xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      xhr.setRequestHeader('apikey', supabasePublishableKey);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.send(formData);
    });

    if (aborted) {
      updateItem(item.id, {
        status: 'cancelled',
        abortController: undefined,
        error: 'Cancelled by user.',
      });
      return;
    }

    if (!uploadResult.ok) {
      updateItem(item.id, {
        status: 'error',
        abortController: undefined,
        error: uploadResult.error || 'Storage upload failed.',
      });
      onNotify('error', `Failed to upload ${item.displayFilename}`, uploadResult.error);
      return;
    }

    updateItem(item.id, {
      status: 'saving',
      progress: 100,
      loadedBytes: item.file.size,
      abortController: undefined,
    });

    const mimeType = item.file.type || 'application/octet-stream';
    const { error: dbError } = await supabase.from('files').insert({
      id: item.id,
      user_id: userId,
      filename: item.displayFilename,
      storage_path: storagePath,
      file_size: item.file.size,
      mime_type: mimeType,
    });

    if (dbError) {
      // Roll back the storage object so there are no orphan blobs
      await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
      updateItem(item.id, {
        status: 'error',
        error: dbError.message,
      });
      onNotify(
        'error',
        `Metadata save failed for ${item.displayFilename}`,
        dbError.message
      );
      return;
    }

    updateItem(item.id, {
      status: 'completed',
      progress: 100,
      loadedBytes: item.file.size,
    });

    onNotify('success', 'File uploaded', `${item.displayFilename} (${formatBytes(item.file.size)})`);
    await onUploadComplete();
  };

  const enqueueFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const knownNames = new Set(existingFilenames.map((n) => n.toLowerCase()));
    uploadHistory.forEach((u) => {
      if (u.status === 'uploading' || u.status === 'saving' || u.status === 'completed') {
        knownNames.add(u.displayFilename.toLowerCase());
      }
    });

    const acceptedItems: UploadItem[] = [];

    for (const file of incoming) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        const errItem: UploadItem = {
          id: crypto.randomUUID(),
          file,
          displayFilename: file.name,
          progress: 0,
          loadedBytes: 0,
          totalBytes: file.size,
          status: 'error',
          error: `Exceeds 100 MB limit (${formatBytes(file.size)}).`,
          createdAt: new Date().toISOString(),
        };
        acceptedItems.push(errItem);
        onNotify(
          'error',
          `${file.name} is too large`,
          'Maximum allowed file size is 100 MB per file.'
        );
        continue;
      }

      const displayFilename = resolveUniqueDisplayFilename(file.name, knownNames);
      acceptedItems.push({
        id: crypto.randomUUID(),
        file,
        displayFilename,
        progress: 0,
        loadedBytes: 0,
        totalBytes: file.size,
        status: 'queued',
        createdAt: new Date().toISOString(),
      });
    }

    onUpdateUploadHistory((prev) => [...acceptedItems, ...prev]);

    acceptedItems.forEach((item) => {
      if (item.status === 'queued') {
        void uploadSingleFile(item);
      }
    });
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      enqueueFiles(e.dataTransfer.files);
    }
  };

  const activeCount = uploadHistory.filter(
    (u) => u.status === 'uploading' || u.status === 'saving' || u.status === 'queued'
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="glass-panel w-full max-w-2xl rounded-3xl p-6 sm:p-7 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200/70 dark:border-slate-800/80">
          <div>
            <h2
              id="upload-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              Upload Files
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Private bucket · Up to 100 MB per file · Duplicate names auto-incremented
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl glass-surface flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label="Close upload dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`mt-5 rounded-2xl border-2 border-dashed p-7 sm:p-8 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-sky-500 bg-sky-500/10'
              : 'border-slate-300/80 dark:border-slate-700/80 hover:border-sky-500/70 glass-surface'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                enqueueFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <div className="mx-auto h-12 w-12 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
            Drag and drop files here, or click to browse
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select one or multiple files from your computer or Android device
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
            <History className="h-3.5 w-3.5" />
            <span>
              Upload Queue & History ({uploadHistory.length})
              {activeCount > 0 ? ` · ${activeCount} active` : ''}
            </span>
          </div>
          {uploadHistory.some((u) => u.status !== 'uploading' && u.status !== 'saving') && (
            <button
              type="button"
              onClick={() =>
                onUpdateUploadHistory((prev) =>
                  prev.filter((u) => u.status === 'uploading' || u.status === 'saving')
                )
              }
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear finished</span>
            </button>
          )}
        </div>

        <div className="mt-3 flex-1 overflow-y-auto space-y-2.5 pr-1">
          {uploadHistory.length === 0 ? (
            <div className="glass-surface rounded-2xl px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No uploads yet in this session. Drop files above to start.
            </div>
          ) : (
            uploadHistory.map((item) => (
              <div
                key={item.id}
                className="glass-surface rounded-2xl px-4 py-3 flex items-center gap-3"
              >
                <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300">
                  <FileUp className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                      {item.displayFilename}
                    </p>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {item.status === 'uploading'
                        ? `${formatBytes(item.loadedBytes)} / ${formatBytes(item.totalBytes)}`
                        : formatBytes(item.totalBytes)}
                    </span>
                  </div>

                  {(item.status === 'uploading' || item.status === 'saving') && (
                    <div className="mt-2">
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-sky-600 dark:bg-sky-400 transition-all duration-150"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.status === 'saving'
                          ? 'Saving metadata...'
                          : `${item.progress}% uploaded`}
                      </p>
                    </div>
                  )}

                  {item.status === 'completed' && (
                    <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Uploaded to private bucket</span>
                    </p>
                  )}

                  {item.status === 'cancelled' && (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Cancelled</span>
                    </p>
                  )}

                  {item.status === 'error' && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.error || 'Upload failed'}</span>
                    </p>
                  )}
                </div>

                <div className="shrink-0 flex items-center gap-1">
                  {item.status === 'uploading' && item.abortController && (
                    <button
                      type="button"
                      onClick={() => item.abortController?.()}
                      className="h-8 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                  {(item.status === 'error' || item.status === 'cancelled') &&
                    item.file.size <= MAX_FILE_SIZE_BYTES && (
                      <button
                        type="button"
                        onClick={() => void uploadSingleFile(item)}
                        className="h-8 px-2.5 rounded-lg text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 transition-colors inline-flex items-center gap-1"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
