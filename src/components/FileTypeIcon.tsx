import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
} from 'lucide-react';
import { getFileCategory } from '../utils/fileHelpers';

interface FileTypeIconProps {
  mimeType: string;
  filename: string;
  size?: 'sm' | 'md' | 'lg';
}

export function FileTypeIcon({ mimeType, filename, size = 'md' }: FileTypeIconProps) {
  const mime = (mimeType || '').toLowerCase();
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const category = getFileCategory(mimeType, filename);

  const boxSizes = {
    sm: 'h-9 w-9 rounded-xl',
    md: 'h-11 w-11 rounded-xl',
    lg: 'h-14 w-14 rounded-2xl',
  };
  const iconSizes = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-7 w-7',
  };

  let colorClasses =
    'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300';
  let Icon = File;

  if (category === 'images') {
    Icon = FileImage;
    colorClasses =
      'bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300';
  } else if (category === 'videos') {
    Icon = FileVideo;
    colorClasses =
      'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300';
  } else if (category === 'archives') {
    Icon = FileArchive;
    colorClasses =
      'bg-amber-500/12 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300';
  } else if (mime.startsWith('audio/') || ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'].includes(ext)) {
    Icon = FileAudio;
    colorClasses =
      'bg-teal-500/12 text-teal-600 dark:bg-teal-400/15 dark:text-teal-300';
  } else if (['xls', 'xlsx', 'csv'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) {
    Icon = FileSpreadsheet;
    colorClasses =
      'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300';
  } else if (['js', 'ts', 'tsx', 'jsx', 'py', 'html', 'css', 'json', 'sql', 'sh'].includes(ext)) {
    Icon = FileCode2;
    colorClasses =
      'bg-cyan-500/12 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300';
  } else if (category === 'documents') {
    Icon = FileText;
    colorClasses =
      'bg-blue-500/12 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300';
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center ${boxSizes[size]} ${colorClasses}`}
      aria-hidden="true"
    >
      <Icon className={iconSizes[size]} strokeWidth={1.8} />
    </div>
  );
}
