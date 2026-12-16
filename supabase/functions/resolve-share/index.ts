import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Share service is not configured on the server.' }, 500);
  }

  let payload: { token?: unknown; action?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const token = typeof payload.token === 'string' ? payload.token.trim() : '';
  const action = payload.action === 'download' ? 'download' : 'inspect';

  if (!token || token.length < 16 || token.length > 256) {
    return jsonResponse({ error: 'Invalid or missing share token.', code: 'not_found' }, 404);
  }

  const tokenHash = await sha256Hex(token);

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: share, error: shareError } = await supabaseAdmin
    .from('file_shares')
    .select(
      `
        id,
        expires_at,
        revoked_at,
        created_at,
        files (
          id,
          filename,
          storage_path,
          file_size,
          mime_type,
          deleted_at
        )
      `
    )
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (shareError) {
    return jsonResponse({ error: 'Unable to validate share link.' }, 500);
  }

  if (!share || !share.files) {
    return jsonResponse({ error: 'This share link does not exist or has been removed.', code: 'not_found' }, 404);
  }

  const fileRecord = Array.isArray(share.files) ? share.files[0] : share.files;
  if (!fileRecord || fileRecord.deleted_at) {
    return jsonResponse({ error: 'The shared file is no longer available.', code: 'not_found' }, 410);
  }

  if (share.revoked_at) {
    return jsonResponse({ error: 'This share link has been revoked by the owner.', code: 'revoked' }, 410);
  }

  if (new Date(share.expires_at).getTime() <= Date.now()) {
    return jsonResponse({ error: 'This share link has expired.', code: 'expired' }, 410);
  }

  const metadata = {
    filename: fileRecord.filename,
    file_size: fileRecord.file_size,
    mime_type: fileRecord.mime_type,
    expires_at: share.expires_at,
    created_at: share.created_at,
  };

  if (action === 'inspect') {
    return jsonResponse({ valid: true, file: metadata }, 200);
  }

  // Generate a short-lived (60 second) signed Storage URL strictly after validation
  const { data: signedData, error: signedError } = await supabaseAdmin.storage
    .from('cloud-files')
    .createSignedUrl(fileRecord.storage_path, 60, {
      download: fileRecord.filename,
    });

  if (signedError || !signedData?.signedUrl) {
    return jsonResponse({ error: 'Could not generate a download link for this file.' }, 500);
  }

  return jsonResponse(
    {
      valid: true,
      file: metadata,
      downloadUrl: signedData.signedUrl,
      expiresInSeconds: 60,
    },
    200
  );
});
