export type NavSection =
  | 'overview'
  | 'files'
  | 'recent'
  | 'shared'
  | 'trash'
  | 'settings';

export type FileCategory =
  | 'all'
  | 'images'
  | 'videos'
  | 'documents'
  | 'archives';

export type SortField = 'created_at' | 'filename' | 'file_size';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'grid' | 'list';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at?: string;
}

export interface CloudFile {
  id: string;
  user_id: string;
  filename: string;
  storage_path: string;
  file_size: number;
  mime_type: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FileShare {
  id: string;
  file_id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
  files?: {
    id: string;
    filename: string;
    file_size: number;
    mime_type: string;
    deleted_at: string | null;
  } | null;
}

export type UploadStatus =
  | 'queued'
  | 'uploading'
  | 'saving'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface UploadItem {
  id: string;
  file: File;
  displayFilename: string;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  status: UploadStatus;
  error?: string;
  createdAt: string;
  abortController?: () => void;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
