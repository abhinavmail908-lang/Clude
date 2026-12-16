import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Archive,
  ArrowDownUp,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  FileText,
  FolderOpen,
  HardDrive,
  Image,
  LayoutGrid,
  Link2,
  List,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Share2,
  Shield,
  Sun,
  Trash2,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';
import {
  STORAGE_BUCKET,
  STORAGE_QUOTA_BYTES,
  supabase,
  supabaseUrl,
} from '../supabase.js';
import type {
  CloudFile,
  FileCategory,
  FileShare,
  NavSection,
  Profile,
  SortDirection,
  SortField,
  ThemePreference,
  UploadItem,
  ViewMode,
} from '../types';
import {
  formatBytes,
  formatDateTime,
  formatRelativeTime,
  getFileCategory,
  getFriendlyMimeLabel,
  matchesCategory,
} from '../utils/fileHelpers';
import { FileDetailsDrawer } from './FileDetailsDrawer';
import { FileTypeIcon } from './FileTypeIcon';
import { ShareModal } from './ShareModal';
import { UploadModal } from './UploadModal';

interface DashboardProps {
  user: User;
  theme: ThemePreference;
  onChangeTheme: (next: ThemePreference) => void;
  onSignOut: () => Promise<void>;
  onNotify: (
    type: 'success' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
}

const PAGE_SIZE = 12;

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Cloud }[] = [
  { id: 'overview', label: 'Overview', icon: HardDrive },
  { id: 'files', label: 'My Files', icon: FolderOpen },
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'shared', label: 'Shared', icon: Share2 },
  { id: 'trash', label: 'Trash', icon: Trash2 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const CATEGORY_TABS: { id: FileCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'images', label: 'Images' },
  { id: 'videos', label: 'Videos' },
  { id: 'documents', label: 'Documents' },
  { id: 'archives', label: 'Archives' },
];

export function Dashboard({
  user,
  theme,
  onChangeTheme,
  onSignOut,
  onNotify,
}: DashboardProps) {
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [files, setFiles] = useState<CloudFile[]>([]);
  const [shares, setShares] = useState<FileShare[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [category, setCategory] = useState<FileCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [page, setPage] = useState(1);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadHistory, setUploadHistory] = useState<UploadItem[]>([]);
  const [shareTarget, setShareTarget] = useState<CloudFile | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<CloudFile | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    mode: 'single' | 'empty';
    file?: CloudFile;
  } | null>(null);
  const [deletingForever, setDeletingForever] = useState(false);

  // Settings form states
  const [fullNameInput, setFullNameInput] = useState('');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const loadWorkspaceData = useCallback(
    async (silent = false) => {
      if (!supabase) return;
      if (!silent) setLoadingData(true);
      else setRefreshing(true);
      setDataError(null);

      try {
        const [profileRes, filesRes, sharesRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, full_name, avatar_url, created_at, updated_at')
            .eq('id', user.id)
            .maybeSingle(),
          supabase
            .from('files')
            .select(
              'id, user_id, filename, storage_path, file_size, mime_type, deleted_at, created_at, updated_at'
            )
            .eq('user_id', user.id)
            .order('created_at', { ascending: false }),
          supabase
            .from('file_shares')
            .select(
              'id, file_id, user_id, token_hash, expires_at, revoked_at, created_at, files(id, filename, file_size, mime_type, deleted_at)'
            )
            .eq('user_id', user.id)
            .order('created_at', { ascending: false }),
        ]);

        if (profileRes.error) throw profileRes.error;
        if (filesRes.error) throw filesRes.error;
        if (sharesRes.error) throw sharesRes.error;

        let resolvedProfile = profileRes.data as Profile | null;
        if (!resolvedProfile) {
          const fallbackName =
            (user.user_metadata?.full_name as string | undefined) || 'Abhinav';
          const { data: createdProfile } = await supabase
            .from('profiles')
            .upsert(
              {
                id: user.id,
                full_name: fallbackName,
                avatar_url:
                  (user.user_metadata?.avatar_url as string | undefined) || null,
              },
              { onConflict: 'id' }
            )
            .select('id, full_name, avatar_url, created_at, updated_at')
            .maybeSingle();
          resolvedProfile = (createdProfile as Profile | null) ?? null;
        }

        setProfile(resolvedProfile);
        setFullNameInput(
          resolvedProfile?.full_name ||
            (user.user_metadata?.full_name as string | undefined) ||
            ''
        );
        setAvatarUrlInput(resolvedProfile?.avatar_url || '');
        setFiles((filesRes.data as CloudFile[]) || []);
        setShares((sharesRes.data as unknown as FileShare[]) || []);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load files from Supabase.';
        setDataError(message);
        onNotify('error', 'Failed to sync cloud data', message);
      } finally {
        setLoadingData(false);
        setRefreshing(false);
      }
    },
    [onNotify, user.id, user.user_metadata]
  );

  useEffect(() => {
    void loadWorkspaceData(false);
  }, [loadWorkspaceData]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [section, category, searchQuery, sortField, sortDirection]);

  const activeFiles = useMemo(
    () => files.filter((f) => !f.deleted_at),
    [files]
  );

  const trashedFiles = useMemo(
    () => files.filter((f) => Boolean(f.deleted_at)),
    [files]
  );

  const totalUsedBytes = useMemo(
    () => files.reduce((acc, f) => acc + Number(f.file_size || 0), 0),
    [files]
  );

  const categoryBreakdown = useMemo(() => {
    const totals = {
      images: { count: 0, bytes: 0 },
      videos: { count: 0, bytes: 0 },
      documents: { count: 0, bytes: 0 },
      archives: { count: 0, bytes: 0 },
      other: { count: 0, bytes: 0 },
    };

    for (const file of activeFiles) {
      const cat = getFileCategory(file.mime_type, file.filename);
      totals[cat].count += 1;
      totals[cat].bytes += Number(file.file_size || 0);
    }

    return totals;
  }, [activeFiles]);

  const activeSharesCount = useMemo(() => {
    const now = Date.now();
    return shares.filter(
      (s) =>
        !s.revoked_at &&
        new Date(s.expires_at).getTime() > now &&
        !s.files?.deleted_at
    ).length;
  }, [shares]);

  const filteredFiles = useMemo(() => {
    const source = section === 'trash' ? trashedFiles : activeFiles;
    const query = searchQuery.trim().toLowerCase();

    const list = source.filter((file) => {
      if (section === 'files' && !matchesCategory(file, category)) {
        return false;
      }
      if (query && !file.filename.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'filename') {
        cmp = a.filename.localeCompare(b.filename, undefined, {
          sensitivity: 'base',
        });
      } else if (sortField === 'file_size') {
        cmp = Number(a.file_size) - Number(b.file_size);
      } else {
        cmp =
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    if (section === 'recent' && !query) {
      return sorted.slice(0, 24);
    }
    return sorted;
  }, [
    activeFiles,
    trashedFiles,
    section,
    category,
    searchQuery,
    sortField,
    sortDirection,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredFiles.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedFiles = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredFiles.slice(start, start + PAGE_SIZE);
  }, [filteredFiles, currentPage]);

  const handleDownloadFile = async (file: CloudFile) => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(file.storage_path, 60, {
          download: file.filename,
        });

      if (error || !data?.signedUrl) {
        onNotify(
          'error',
          'Download failed',
          error?.message || 'Could not generate a signed download link.'
        );
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = data.signedUrl;
      anchor.download = file.filename;
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      onNotify('info', 'Downloading file', file.filename);
    } catch (err) {
      onNotify(
        'error',
        'Download error',
        err instanceof Error ? err.message : 'Unable to download file.'
      );
    }
  };

  const handleMoveToTrash = async (file: CloudFile) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('files')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', file.id)
      .eq('user_id', user.id);

    if (error) {
      onNotify('error', 'Could not move to trash', error.message);
      return;
    }

    if (detailsTarget?.id === file.id) setDetailsTarget(null);
    onNotify('success', 'Moved to Trash', file.filename);
    await loadWorkspaceData(true);
  };

  const handleRestoreFile = async (file: CloudFile) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('files')
      .update({ deleted_at: null })
      .eq('id', file.id)
      .eq('user_id', user.id);

    if (error) {
      onNotify('error', 'Could not restore file', error.message);
      return;
    }

    onNotify('success', 'File restored', file.filename);
    await loadWorkspaceData(true);
  };

  const handleExecutePermanentDelete = async () => {
    if (!supabase || !confirmDeleteTarget || deletingForever) return;
    setDeletingForever(true);

    try {
      const targets =
        confirmDeleteTarget.mode === 'empty'
          ? trashedFiles
          : confirmDeleteTarget.file
            ? [confirmDeleteTarget.file]
            : [];

      if (targets.length === 0) {
        setConfirmDeleteTarget(null);
        return;
      }

      const paths = targets.map((t) => t.storage_path);
      const { error: storageError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .remove(paths);

      if (storageError) {
        onNotify('error', 'Storage deletion failed', storageError.message);
        return;
      }

      const ids = targets.map((t) => t.id);
      const { error: dbError } = await supabase
        .from('files')
        .delete()
        .in('id', ids)
        .eq('user_id', user.id);

      if (dbError) {
        onNotify('error', 'Database deletion failed', dbError.message);
        return;
      }

      onNotify(
        'success',
        targets.length === 1 ? 'Permanently deleted' : 'Trash emptied',
        targets.length === 1
          ? targets[0].filename
          : `${targets.length} files permanently removed.`
      );
      setConfirmDeleteTarget(null);
      await loadWorkspaceData(true);
    } finally {
      setDeletingForever(false);
    }
  };

  const handleRevokeShare = async (shareId: string) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('file_shares')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', shareId)
      .eq('user_id', user.id);

    if (error) {
      onNotify('error', 'Could not revoke link', error.message);
      return;
    }

    onNotify('success', 'Share link revoked', 'The link can no longer be used.');
    await loadWorkspaceData(true);
  };

  const handleDeleteShareRecord = async (shareId: string) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('file_shares')
      .delete()
      .eq('id', shareId)
      .eq('user_id', user.id);

    if (error) {
      onNotify('error', 'Could not remove share record', error.message);
      return;
    }

    onNotify('info', 'Share record removed');
    await loadWorkspaceData(true);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || savingProfile) return;
    setSavingProfile(true);

    try {
      const trimmedName = fullNameInput.trim();
      const trimmedAvatar = avatarUrlInput.trim();

      if (
        trimmedAvatar &&
        !/^https?:\/\/.+/i.test(trimmedAvatar)
      ) {
        onNotify(
          'error',
          'Invalid avatar URL',
          'Avatar URL must begin with http:// or https://.'
        );
        return;
      }

      const { error: dbError } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          full_name: trimmedName || null,
          avatar_url: trimmedAvatar || null,
        },
        { onConflict: 'id' }
      );

      if (dbError) {
        onNotify('error', 'Could not save profile', dbError.message);
        return;
      }

      await supabase.auth.updateUser({
        data: {
          full_name: trimmedName || null,
          avatar_url: trimmedAvatar || null,
        },
      });

      onNotify('success', 'Profile updated');
      await loadWorkspaceData(true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || savingPassword) return;
    if (newPassword.length < 8) {
      onNotify('error', 'Password too short', 'Use at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      onNotify('error', 'Passwords do not match');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        onNotify('error', 'Password update failed', error.message);
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify('success', 'Password updated');
    } finally {
      setSavingPassword(false);
    }
  };

  const displayName =
    profile?.full_name ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split('@')[0] ||
    'Owner';

  const usagePercent = Math.min(
    100,
    Math.round((totalUsedBytes / STORAGE_QUOTA_BYTES) * 1000) / 10
  );

  const navigateToSection = (next: NavSection, nextCategory?: FileCategory) => {
    setSection(next);
    if (nextCategory) setCategory(nextCategory);
    setMobileNavOpen(false);
  };

  const activeNavLabel =
    NAV_ITEMS.find((n) => n.id === section)?.label || 'Overview';

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2.5 px-2 py-1">
        <div className="h-9 w-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm shrink-0">
          <Cloud className="h-5 w-5" />
        </div>
        <span className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
          Abhinav Cloud
        </span>
      </div>

      <button
        type="button"
        onClick={() => {
          setUploadOpen(true);
          setMobileNavOpen(false);
        }}
        className="mt-6 h-11 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 active:scale-[0.99] text-white text-sm font-medium shadow-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap"
      >
        <Plus className="h-4 w-4" />
        <span>Upload Files</span>
      </button>

      <nav className="mt-6 space-y-1 flex-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToSection(item.id)}
              className={`w-full h-11 px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-all ${
                isActive
                  ? 'glass-panel text-sky-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-slate-800/40 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
              </span>
              {item.id === 'trash' && trashedFiles.length > 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {trashedFiles.length}
                </span>
              )}
              {item.id === 'shared' && activeSharesCount > 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeSharesCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800/80 space-y-3">
        <div className="px-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Storage</span>
            <span>{usagePercent}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-600 dark:bg-sky-400 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(totalUsedBytes > 0 ? 2 : 0, usagePercent)}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {formatBytes(totalUsedBytes)} of {formatBytes(STORAGE_QUOTA_BYTES)}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
              />
            ) : (
              <div className="h-9 w-9 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 font-display text-sm font-semibold flex items-center justify-center shrink-0">
                {displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="h-9 w-9 rounded-xl glass-surface flex items-center justify-center text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 shrink-0 transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderFileBrowser = (showCategories: boolean) => {
    const isTrash = section === 'trash';

    return (
      <div className="space-y-5">
        <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isTrash ? 'Search trash...' : 'Search files by name...'}
                className="w-full h-10 pl-10 pr-4 rounded-xl glass-surface text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 glass-surface rounded-xl px-2.5 h-10">
                <ArrowDownUp className="h-3.5 w-3.5 text-slate-400" />
                <select
                  aria-label="Sort files by"
                  value={sortField}
                  onChange={(e) => setSortField(e.target.value as SortField)}
                  className="bg-transparent text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="created_at" className="bg-white dark:bg-slate-900">
                    Date
                  </option>
                  <option value="filename" className="bg-white dark:bg-slate-900">
                    Name
                  </option>
                  <option value="file_size" className="bg-white dark:bg-slate-900">
                    Size
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
                  }
                  className="px-1.5 py-0.5 rounded-md text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Toggle sort order"
                >
                  {sortDirection === 'asc' ? 'Asc' : 'Desc'}
                </button>
              </div>

              <div className="flex items-center p-1 rounded-xl glass-surface h-10">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  aria-label="List view"
                >
                  <List className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">List</span>
                </button>
              </div>

              {isTrash && trashedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTarget({ mode: 'empty' })}
                  className="h-10 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Empty Trash
                </button>
              )}
            </div>
          </div>

          {showCategories && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'glass-surface text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loadingData ? (
          <div
            className={
              viewMode === 'grid'
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'
                : 'glass-panel rounded-3xl p-4 space-y-3'
            }
          >
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="glass-surface rounded-2xl p-4 h-28 animate-pulse bg-slate-200/50 dark:bg-slate-800/40"
              />
            ))}
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              {isTrash ? (
                <Trash2 className="h-6 w-6" />
              ) : (
                <FolderOpen className="h-6 w-6" />
              )}
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
              {searchQuery
                ? 'No matching files found'
                : isTrash
                  ? 'Trash is empty'
                  : 'No files here yet'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {searchQuery
                ? 'Try clearing your search query or switching categories.'
                : isTrash
                  ? 'Files moved to Trash appear here until you restore or permanently delete them.'
                  : 'Upload your first file to store it privately in Supabase Storage.'}
            </p>
            {!isTrash && !searchQuery && (
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="mt-5 h-10 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
              >
                <UploadCloud className="h-4 w-4" />
                <span>Upload Files</span>
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {paginatedFiles.map((file) => (
              <article
                key={file.id}
                className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-4 hover:border-sky-400/50 transition-all"
              >
                <button
                  type="button"
                  onClick={() => !isTrash && setDetailsTarget(file)}
                  className="text-left flex items-start gap-3 min-w-0 group"
                >
                  <FileTypeIcon
                    mimeType={file.mime_type}
                    filename={file.filename}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium text-slate-900 dark:text-white truncate group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                      {file.filename}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      {formatBytes(file.file_size)}
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      {getFriendlyMimeLabel(file.mime_type, file.filename)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatRelativeTime(file.created_at)}
                    </p>
                  </div>
                </button>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-1">
                  {isTrash ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleRestoreFile(file)}
                        className="h-8 px-2.5 rounded-lg text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 inline-flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restore</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteTarget({ mode: 'single', file })
                        }
                        className="h-8 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDownloadFile(file)}
                        className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/70 inline-flex items-center gap-1 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setShareTarget(file)}
                          className="h-8 w-8 rounded-lg text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/10 flex items-center justify-center transition-colors"
                          aria-label={`Share ${file.filename}`}
                          title="Share"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveToTrash(file)}
                          className="h-8 w-8 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                          aria-label={`Move ${file.filename} to trash`}
                          title="Move to Trash"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="glass-panel rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 px-4 font-medium">Name</th>
                    <th className="py-3.5 px-4 font-medium hidden md:table-cell">
                      Type
                    </th>
                    <th className="py-3.5 px-4 font-medium text-right">Size</th>
                    <th className="py-3.5 px-4 font-medium hidden sm:table-cell text-right">
                      Uploaded
                    </th>
                    <th className="py-3.5 px-4 font-medium text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/70 text-sm">
                  {paginatedFiles.map((file) => (
                    <tr
                      key={file.id}
                      className="hover:bg-white/40 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => !isTrash && setDetailsTarget(file)}
                          className="flex items-center gap-3 text-left min-w-0 max-w-xs sm:max-w-sm"
                        >
                          <FileTypeIcon
                            mimeType={file.mime_type}
                            filename={file.filename}
                            size="sm"
                          />
                          <span className="font-medium text-slate-900 dark:text-white truncate hover:text-sky-600 dark:hover:text-sky-300">
                            {file.filename}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                        {getFriendlyMimeLabel(file.mime_type, file.filename)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(file.file_size)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 text-right tabular-nums hidden sm:table-cell whitespace-nowrap">
                        {formatRelativeTime(file.created_at)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isTrash ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleRestoreFile(file)}
                                className="h-8 px-2.5 rounded-lg text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-500/10"
                              >
                                Restore
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteTarget({ mode: 'single', file })
                                }
                                className="h-8 px-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                              >
                                Delete
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleDownloadFile(file)}
                                className="h-8 w-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                                aria-label={`Download ${file.filename}`}
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setShareTarget(file)}
                                className="h-8 w-8 rounded-lg text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/10 inline-flex items-center justify-center"
                                aria-label={`Share ${file.filename}`}
                              >
                                <Share2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleMoveToTrash(file)}
                                className="h-8 w-8 rounded-lg text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center"
                                aria-label={`Move ${file.filename} to trash`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-4 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredFiles.length)} of{' '}
              {filteredFiles.length}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-9 px-3 rounded-xl glass-surface text-xs font-medium disabled:opacity-40 flex items-center gap-1"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums px-1">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-9 px-3 rounded-xl glass-surface text-xs font-medium disabled:opacity-40 flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="liquid-canvas min-h-screen text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 p-4 flex-col sticky top-0 h-screen">
        <div className="glass-panel rounded-3xl p-4 flex-1 flex flex-col">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] h-full p-4 flex flex-col">
            <div className="glass-panel rounded-3xl p-4 flex-1 flex flex-col relative">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="absolute right-4 top-4 h-9 w-9 rounded-xl glass-surface flex items-center justify-center text-slate-500"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="px-4 sm:px-6 lg:px-8 pt-4 pb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden h-11 w-11 rounded-xl glass-panel flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Abhinav Cloud / {activeNavLabel}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadWorkspaceData(true)}
              disabled={refreshing}
              className="h-10 w-10 rounded-xl glass-panel flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
              aria-label="Refresh files"
              title="Refresh"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() =>
                onChangeTheme(theme === 'dark' ? 'light' : 'dark')
              }
              className="h-10 w-10 rounded-xl glass-panel flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
              aria-label="Toggle light or dark theme"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium shadow-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <UploadCloud className="h-4 w-4" />
              <span className="hidden sm:inline">Upload</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-4 pb-12 max-w-[1400px] w-full">
          {dataError && (
            <div
              role="alert"
              className="mb-5 glass-panel rounded-2xl px-4 py-3.5 border border-rose-500/30 flex items-center justify-between gap-4 text-xs text-rose-700 dark:text-rose-300"
            >
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => void loadWorkspaceData(false)}
                className="font-medium underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {section === 'overview' && (
            <div className="space-y-6">
              {/* Welcome & Storage Usage */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
                <section className="glass-panel rounded-3xl p-6 sm:p-7 xl:col-span-2 flex flex-col justify-between gap-6">
                  <div>
                    <p className="text-xs font-medium text-sky-700 dark:text-sky-300">
                      Private Personal Vault
                    </p>
                    <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                      Welcome back, {displayName}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                      All files are stored privately inside your Supabase bucket with row-level access control and expiring SHA-256 share tokens.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      className="h-11 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-medium inline-flex items-center gap-2 shadow-sm transition-colors"
                    >
                      <UploadCloud className="h-4 w-4" />
                      <span>Upload Files</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateToSection('files', 'all')}
                      className="h-11 px-5 rounded-xl glass-surface text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-sky-400/70 transition-colors"
                    >
                      Browse All Files ({activeFiles.length})
                    </button>
                  </div>
                </section>

                <section className="glass-panel rounded-3xl p-6 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        Storage Usage
                      </h2>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {usagePercent}%
                      </span>
                    </div>
                    <p className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatBytes(totalUsedBytes)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      of {formatBytes(STORAGE_QUOTA_BYTES)} allocated ·{' '}
                      {activeFiles.length} active · {trashedFiles.length} in trash
                    </p>
                  </div>

                  <div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-600 dark:bg-sky-400 rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(totalUsedBytes > 0 ? 2 : 0, usagePercent)}%`,
                        }}
                      />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-y-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Images · {formatBytes(categoryBreakdown.images.bytes)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Videos · {formatBytes(categoryBreakdown.videos.bytes)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Docs · {formatBytes(categoryBreakdown.documents.bytes)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Archives · {formatBytes(categoryBreakdown.archives.bytes)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>

              {/* Category Shortcuts */}
              <section>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
                  Categories
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    {
                      id: 'images' as FileCategory,
                      label: 'Images',
                      icon: Image,
                      stat: categoryBreakdown.images,
                    },
                    {
                      id: 'videos' as FileCategory,
                      label: 'Videos',
                      icon: Video,
                      stat: categoryBreakdown.videos,
                    },
                    {
                      id: 'documents' as FileCategory,
                      label: 'Documents',
                      icon: FileText,
                      stat: categoryBreakdown.documents,
                    },
                    {
                      id: 'archives' as FileCategory,
                      label: 'Archives',
                      icon: Archive,
                      stat: categoryBreakdown.archives,
                    },
                  ].map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => navigateToSection('files', cat.id)}
                        className="glass-panel rounded-2xl p-4 text-left hover:border-sky-400/60 transition-all"
                      >
                        <div className="h-10 w-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                          <Icon className="h-5 w-5" />
                        </div>
                        <p className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {cat.label}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {cat.stat.count} {cat.stat.count === 1 ? 'file' : 'files'} ·{' '}
                          {formatBytes(cat.stat.bytes)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Recent Files Preview */}
              <section className="glass-panel rounded-3xl p-5 sm:p-6">
                <div className="flex items-center justify-between gap-4 mb-4">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Recent Files
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigateToSection('recent')}
                    className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    View all
                  </button>
                </div>

                {loadingData ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-14 rounded-2xl animate-pulse bg-slate-200/60 dark:bg-slate-800/50"
                      />
                    ))}
                  </div>
                ) : activeFiles.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No files uploaded yet. Upload your first file to see it here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                    {activeFiles.slice(0, 6).map((file) => (
                      <div
                        key={file.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailsTarget(file)}
                          className="flex items-center gap-3 min-w-0 text-left group"
                        >
                          <FileTypeIcon
                            mimeType={file.mime_type}
                            filename={file.filename}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate group-hover:text-sky-600 dark:group-hover:text-sky-300">
                              {file.filename}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatBytes(file.file_size)} ·{' '}
                              {formatRelativeTime(file.created_at)}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownloadFile(file)}
                            className="h-9 w-9 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                            aria-label={`Download ${file.filename}`}
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareTarget(file)}
                            className="h-9 w-9 rounded-xl text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-500/10 flex items-center justify-center transition-colors"
                            aria-label={`Share ${file.filename}`}
                          >
                            <Share2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {section === 'files' && renderFileBrowser(true)}
          {section === 'recent' && renderFileBrowser(false)}
          {section === 'trash' && renderFileBrowser(false)}

          {section === 'shared' && (
            <div className="glass-panel rounded-3xl p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/80">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Shared Links ({shares.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Links expire automatically and can be revoked immediately at any time.
                  </p>
                </div>
              </div>

              {loadingData ? (
                <div className="mt-4 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-2xl animate-pulse bg-slate-200/60 dark:bg-slate-800/50"
                    />
                  ))}
                </div>
              ) : shares.length === 0 ? (
                <div className="py-10 text-center">
                  <div className="mx-auto h-12 w-12 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <Link2 className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                    No shared links yet
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Select Share on any file in My Files to create an expiring download link.
                  </p>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-200/60 dark:divide-slate-800/70">
                  {shares.map((share) => {
                    const isRevoked = Boolean(share.revoked_at);
                    const isExpired =
                      new Date(share.expires_at).getTime() <= Date.now();
                    const isTrashed = Boolean(share.files?.deleted_at);
                    const statusLabel = isRevoked
                      ? 'Revoked'
                      : isTrashed
                        ? 'File in Trash'
                        : isExpired
                          ? 'Expired'
                          : 'Active';

                    const statusColor =
                      statusLabel === 'Active'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : statusLabel === 'Revoked'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400';

                    const parentFile = activeFiles.find(
                      (f) => f.id === share.file_id
                    );

                    return (
                      <div
                        key={share.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileTypeIcon
                            mimeType={
                              share.files?.mime_type || 'application/octet-stream'
                            }
                            filename={share.files?.filename || 'Shared file'}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {share.files?.filename || 'Deleted file'}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              <span className={`font-medium ${statusColor}`}>
                                {statusLabel}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span>
                                {isRevoked
                                  ? `Revoked ${formatDateTime(share.revoked_at!)}`
                                  : `Expires ${formatDateTime(share.expires_at)}`}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {parentFile && (
                            <button
                              type="button"
                              onClick={() => setShareTarget(parentFile)}
                              className="h-9 px-3 rounded-xl glass-surface text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-sky-400/60 transition-colors"
                            >
                              New Link
                            </button>
                          )}
                          {!isRevoked && !isExpired && !isTrashed && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeShare(share.id)}
                              className="h-9 px-3 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Revoke</span>
                            </button>
                          )}
                          {(isRevoked || isExpired) && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteShareRecord(share.id)}
                              className="h-9 px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/60 transition-colors"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveProfile}
                className="glass-panel rounded-3xl p-6 space-y-4"
              >
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Profile Settings
                </h2>

                <div>
                  <label
                    htmlFor="profile-email"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Account Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    readOnly
                    value={user.email || ''}
                    className="w-full h-10 px-3.5 rounded-xl glass-surface text-sm text-slate-500 dark:text-slate-400 cursor-default"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={fullNameInput}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    placeholder="Your name"
                    className="w-full h-10 px-3.5 rounded-xl glass-surface text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-avatar"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Avatar Image URL (optional)
                  </label>
                  <input
                    id="profile-avatar"
                    type="url"
                    value={avatarUrlInput}
                    onChange={(e) => setAvatarUrlInput(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-10 px-3.5 rounded-xl glass-surface text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-10 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <Check className="h-4 w-4" />
                  <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </form>

              <div className="space-y-6">
                <form
                  onSubmit={handleChangePassword}
                  className="glass-panel rounded-3xl p-6 space-y-4"
                >
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Security & Password
                  </h2>
                  <div>
                    <label
                      htmlFor="settings-new-pw"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      New Password
                    </label>
                    <input
                      id="settings-new-pw"
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full h-10 px-3.5 rounded-xl glass-surface text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-confirm-pw"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Confirm New Password
                    </label>
                    <input
                      id="settings-confirm-pw"
                      type="password"
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full h-10 px-3.5 rounded-xl glass-surface text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="h-10 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium disabled:opacity-60 transition-opacity"
                  >
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </form>

                <section className="glass-panel rounded-3xl p-6 space-y-4">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Appearance & Connection
                  </h2>

                  <div className="flex items-center gap-2">
                    {(['light', 'dark', 'system'] as ThemePreference[]).map(
                      (opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onChangeTheme(opt)}
                          className={`h-9 px-4 rounded-xl text-xs font-medium capitalize transition-colors ${
                            theme === opt
                              ? 'bg-sky-600 text-white'
                              : 'glass-surface text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {opt}
                        </button>
                      )
                    )}
                  </div>

                  <dl className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5" />
                        <span>Supabase Endpoint</span>
                      </dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200 truncate">
                        {supabaseUrl}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400">
                        Private Bucket
                      </dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200">
                        {STORAGE_BUCKET}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <UploadModal
        isOpen={uploadOpen}
        userId={user.id}
        existingFilenames={files.map((f) => f.filename)}
        uploadHistory={uploadHistory}
        onUpdateUploadHistory={setUploadHistory}
        onClose={() => setUploadOpen(false)}
        onUploadComplete={() => loadWorkspaceData(true)}
        onNotify={onNotify}
      />

      <ShareModal
        file={shareTarget}
        userId={user.id}
        shares={shares}
        onClose={() => setShareTarget(null)}
        onShareCreated={() => loadWorkspaceData(true)}
        onRevokeShare={handleRevokeShare}
        onNotify={onNotify}
      />

      <FileDetailsDrawer
        file={detailsTarget}
        onClose={() => setDetailsTarget(null)}
        onDownload={handleDownloadFile}
        onShare={(f) => {
          setDetailsTarget(null);
          setShareTarget(f);
        }}
        onMoveToTrash={handleMoveToTrash}
      />

      {confirmDeleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
        >
          <div className="glass-panel w-full max-w-md rounded-3xl p-6 space-y-4">
            <h2
              id="confirm-delete-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              {confirmDeleteTarget.mode === 'empty'
                ? `Permanently delete ${trashedFiles.length} files?`
                : `Permanently delete “${confirmDeleteTarget.file?.filename}”?`}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              This removes the encrypted object from Supabase Storage and deletes all associated share links. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingForever}
                onClick={() => setConfirmDeleteTarget(null)}
                className="h-10 px-4 rounded-xl glass-surface text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingForever}
                onClick={() => void handleExecutePermanentDelete()}
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-medium"
              >
                {deletingForever ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
