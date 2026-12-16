import type { CloudFile, FileCategory } from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = date.getTime() - Date.now();
  const absSec = Math.round(Math.abs(diffMs) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  if (absSec < 60) return rtf.format(Math.round(diffMs / 1000), 'second');
  const absMin = Math.round(absSec / 60);
  if (absMin < 60) return rtf.format(Math.round(diffMs / 60000), 'minute');
  const absHour = Math.round(absMin / 60);
  if (absHour < 24) return rtf.format(Math.round(diffMs / 3600000), 'hour');
  const absDay = Math.round(absHour / 24);
  if (absDay < 30) return rtf.format(Math.round(diffMs / 86400000), 'day');
  return formatDateTime(iso);
}

export function getFileCategory(mimeType: string, filename: string): Exclude<FileCategory, 'all'> | 'other' {
  const mime = (mimeType || '').toLowerCase();
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'heic', 'bmp'].includes(ext)
  ) {
    return 'images';
  }
  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'].includes(ext)
  ) {
    return 'videos';
  }
  if (
    mime.includes('zip') ||
    mime.includes('tar') ||
    mime.includes('gzip') ||
    mime.includes('rar') ||
    mime.includes('7z') ||
    mime.includes('compressed') ||
    ['zip', 'tar', 'gz', 'tgz', 'rar', '7z', 'bz2', 'xz'].includes(ext)
  ) {
    return 'archives';
  }
  if (
    mime.startsWith('text/') ||
    mime.includes('pdf') ||
    mime.includes('word') ||
    mime.includes('document') ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    mime.includes('json') ||
    mime.includes('csv') ||
    ['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'csv', 'xls', 'xlsx', 'ppt', 'pptx', 'json'].includes(ext)
  ) {
    return 'documents';
  }
  return 'other';
}

export function getFriendlyMimeLabel(mimeType: string, filename: string): string {
  const ext = filename.includes('.') ? filename.split('.').pop()?.toUpperCase() : '';
  if (!mimeType || mimeType === 'application/octet-stream') {
    return ext ? `${ext} File` : 'Binary File';
  }
  if (mimeType === 'application/pdf') return 'PDF Document';
  if (mimeType.startsWith('image/')) return `${ext || mimeType.replace('image/', '').toUpperCase()} Image`;
  if (mimeType.startsWith('video/')) return `${ext || mimeType.replace('video/', '').toUpperCase()} Video`;
  if (mimeType.startsWith('audio/')) return `${ext || mimeType.replace('audio/', '').toUpperCase()} Audio`;
  if (mimeType.includes('zip') || mimeType.includes('compressed')) return `${ext || 'ZIP'} Archive`;
  if (mimeType.startsWith('text/')) return `${ext || 'TEXT'} Document`;
  return ext ? `${ext} File` : mimeType;
}

export function sanitizeStorageFilename(filename: string): string {
  const cleaned = filename
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_{2,}/g, '_')
    .trim();
  return cleaned || 'untitled_file';
}

export function resolveUniqueDisplayFilename(
  desiredName: string,
  existingNames: Set<string>
): string {
  if (!existingNames.has(desiredName.toLowerCase())) {
    existingNames.add(desiredName.toLowerCase());
    return desiredName;
  }

  const lastDot = desiredName.lastIndexOf('.');
  const hasExt = lastDot > 0 && lastDot < desiredName.length - 1;
  const stem = hasExt ? desiredName.slice(0, lastDot) : desiredName;
  const ext = hasExt ? desiredName.slice(lastDot) : '';

  let counter = 1;
  while (counter < 10000) {
    const candidate = `${stem} (${counter})${ext}`;
    if (!existingNames.has(candidate.toLowerCase())) {
      existingNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }

  const fallback = `${stem} (${Date.now()})${ext}`;
  existingNames.add(fallback.toLowerCase());
  return fallback;
}

export function matchesCategory(file: CloudFile, category: FileCategory): boolean {
  if (category === 'all') return true;
  return getFileCategory(file.mime_type, file.filename) === category;
}

export function generateRandomShareToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isPreviewableImage(mimeType: string, filename: string): boolean {
  const mime = (mimeType || '').toLowerCase();
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(ext)
  );
}

export function isPreviewableVideo(mimeType: string, filename: string): boolean {
  const mime = (mimeType || '').toLowerCase();
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return mime.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext);
}

export function isPreviewablePdf(mimeType: string, filename: string): boolean {
  const mime = (mimeType || '').toLowerCase();
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return mime === 'application/pdf' || ext === 'pdf';
}
