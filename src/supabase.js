import { createClient } from '@supabase/supabase-js';

export const STORAGE_BUCKET = 'cloud-files';
export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
export const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB workspace quota

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const rawPublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

const rawOwnerEmail = (import.meta.env.VITE_OWNER_EMAIL ?? 'abhinavmail908@gmail.com')
  .trim()
  .toLowerCase();

/**
 * When non-null, dashboard access is restricted exclusively to this owner email.
 * Set VITE_OWNER_EMAIL="*" in environment variables to permit multi-user accounts.
 */
export const ALLOWED_OWNER_EMAIL =
  rawOwnerEmail === '*' || rawOwnerEmail === '' ? null : rawOwnerEmail;

function detectServiceRoleMistake(key) {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

const missingVars = [];
if (!rawUrl) missingVars.push('VITE_SUPABASE_URL');
if (!rawPublishableKey) missingVars.push('VITE_SUPABASE_PUBLISHABLE_KEY');

let configError = null;
if (missingVars.length > 0) {
  configError = `Missing required environment variable${missingVars.length > 1 ? 's' : ''}: ${missingVars.join(', ')}.`;
} else if (!/^https?:\/\/.+/i.test(rawUrl)) {
  configError = 'VITE_SUPABASE_URL must be a valid http(s) Supabase project URL.';
} else if (detectServiceRoleMistake(rawPublishableKey)) {
  configError =
    'A Supabase service_role or secret key was detected in VITE_SUPABASE_PUBLISHABLE_KEY. Replace it with your public anon / publishable key immediately.';
}

export const supabaseUrl = rawUrl;
export const supabasePublishableKey = rawPublishableKey;
export const supabaseConfigError = configError;
export const isSupabaseConfigured = !configError;

export const supabase = isSupabaseConfigured
  ? createClient(rawUrl, rawPublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function isAuthorizedOwnerEmail(email) {
  if (!ALLOWED_OWNER_EMAIL) return true;
  if (!email) return false;
  return email.trim().toLowerCase() === ALLOWED_OWNER_EMAIL;
}
