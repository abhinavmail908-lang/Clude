# Abhinav Cloud

Private Liquid Glass cloud file hosting, management, and secure link-sharing platform powered by **React**, **Vite**, **Tailwind CSS**, and **Supabase** (PostgreSQL, Auth, Storage, and Edge Functions).

---

## Architecture Overview

- **Frontend**: React + Vite + Tailwind CSS v4 (`src/supabase.js`, `src/App.tsx`, `src/components/*`).
- **Database**: Supabase PostgreSQL (`profiles`, `files`, `file_shares`) protected with Row Level Security (`auth.uid() = user_id` + single-owner restriction).
- **Private Storage**: Private bucket `cloud-files` (`public = false`, `100 MB` max file size) with path pattern `user_id/unique_file_id/sanitized_filename`.
- **Secure Sharing**: Browser generates a 32-byte cryptographically random token and stores only its SHA-256 `token_hash` in `file_shares`. Public `/s/:token` downloads are validated server-side by the `resolve-share` Supabase Edge Function before minting a 60-second signed Storage URL.

---

## 1. Environment Variables

Copy `.env.example` to `.env` for local development, or configure these in **Netlify → Site configuration → Environment variables** (or **AI Studio → Secrets**):

```env
VITE_SUPABASE_URL="https://mzbfapfdfgwznexbpuxb.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="your-supabase-publishable-or-anon-key"
VITE_OWNER_EMAIL="abhinavmail908@gmail.com"
```

> **Important Security Note**:
> - Only place your Supabase **Publishable / Anon Key** in `VITE_SUPABASE_PUBLISHABLE_KEY`.
> - Never put `SUPABASE_SERVICE_ROLE_KEY` or account passwords in `.env` or frontend code.
> - Because Vite embeds `VITE_*` variables at build time, always trigger a fresh build (`npm run build`) after updating environment variables on Netlify.

---

## 2. Supabase Database & Storage Setup

1. Open your Supabase project dashboard (`https://mzbfapfdfgwznexbpuxb.supabase.co`).
2. Go to **SQL Editor → New query**.
3. Paste the entire contents of `supabase/migrations/001_initial_schema.sql` and click **Run**.
   - This migration is **idempotent**: it preserves any existing tables or rows, adds missing columns/indexes/constraints, creates the private `cloud-files` bucket (`100 MB` limit), and enables strict RLS policies.
4. Go to **Authentication → URL Configuration**:
   - Set **Site URL** to your production URL (e.g., your Netlify URL) or local dev URL.
   - Add Redirect URLs for `/reset-password` (e.g. `https://your-site.netlify.app/reset-password`).

---

## 3. Private Owner Account Setup

1. Create your personal account (`abhinavmail908@gmail.com`) either via:
   - **Supabase Dashboard → Authentication → Users → Add User** (with your chosen password and Auto Confirm enabled), **or**
   - The **Create account** flow on the Abhinav Cloud sign-in page.
2. *(Recommended for strict privacy)* Once your account is created, open **Supabase Dashboard → Authentication → Providers → Email** and disable **Allow new users to sign up** if you never want additional users registered in Supabase Auth.
3. By default, both the frontend (`VITE_OWNER_EMAIL="abhinavmail908@gmail.com"`) and the SQL `public.is_private_owner()` function restrict access strictly to `abhinavmail908@gmail.com`. To enable multi-user mode later while keeping per-user `auth.uid()` isolation, set `VITE_OWNER_EMAIL="*"` and update `public.is_private_owner()` in SQL to `SELECT true;`.

---

## 4. Deploy the `resolve-share` Edge Function

Public share links (`/s/:token`) validate expiration and revocation through `supabase/functions/resolve-share/index.ts`.

Using the Supabase CLI:

```bash
npm install -g supabase
supabase login
supabase link --project-ref mzbfapfdfgwznexbpuxb
supabase functions deploy resolve-share --no-verify-jwt
```

> `--no-verify-jwt` is required because external visitors opening `/s/:token` are unauthenticated; the Edge Function securely hashes the incoming token and validates `revoked_at` and `expires_at` using `SUPABASE_SERVICE_ROLE_KEY` (automatically injected in Supabase Edge Function runtime).

---

## 5. Local Development & Netlify Deployment

### Local Development
```bash
npm install
npm run dev
```

### Production Build & Netlify
`netlify.toml` is already configured with:
- Build command: `npm run build`
- Publish directory: `dist`
- SPA redirect (`/* -> /index.html` with `200`) so `/s/:token` and `/reset-password` resolve cleanly.

Steps on Netlify:
1. Push this repository to GitHub/GitLab/Bitbucket (or upload build output).
2. Connect the repository in Netlify.
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_OWNER_EMAIL` in Netlify **Environment Variables** before deploying.
4. Deploy!

---

## 6. Android-Friendly Setup Instructions

### Option A: Use Abhinav Cloud Like a Native App on Android (No PC Required)
1. Deploy the app to Netlify (or open your hosted URL) in **Google Chrome** on Android.
2. Tap the **⋮ (three dots)** menu in the top-right corner of Chrome.
3. Tap **Add to Home screen** → **Install** (or **Add**).
4. Open **Abhinav Cloud** from your Android home screen:
   - Tap **Upload Files** to pick photos, videos, PDFs, or ZIP archives directly from Android **Files**, **Photos**, or **Downloads**.
   - Use **Share** to generate a 7-day link and paste it straight into WhatsApp, Telegram, or Email.

### Option B: Build & Deploy from Android (Termux)
If you manage the codebase directly on an Android device using **Termux**:
```bash
pkg update && pkg upgrade -y
pkg install -y nodejs-lts git
git clone <your-repo-url> abhinav-cloud
cd abhinav-cloud
cp .env.example .env
# Edit .env with your VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
npm install
npm run build
```

---

## 7. End-to-End Verification Checklist

1. Register `abhinavmail908@gmail.com` (or add in Supabase Auth) and confirm `profiles` row is created.
2. Sign in and verify session persists across page reload.
3. Upload single and multiple files via drag-and-drop; verify live progress and cancellation support.
4. Confirm uploaded objects exist in Supabase Storage (`cloud-files/<user_id>/<file_id>/<filename>`).
5. Confirm file metadata exists in PostgreSQL `public.files`.
6. Download a file via signed URL and preview an image/PDF in File Details.
7. Search files by name, switch categories (`Images`, `Videos`, `Documents`, `Archives`), sort, and toggle Grid/List views.
8. Generate a 7-day share link and copy it.
9. Open `/s/<token>` in an incognito/logged-out browser and verify download succeeds.
10. Revoke the share link in **Shared** (or Share modal).
11. Reload `/s/<token>` and confirm access is blocked (`Revoked`).
12. Move a file to **Trash**, restore it, then permanently delete it (confirm removal from both `files` and `cloud-files` Storage).
13. Confirm unauthenticated users or non-owner accounts cannot read `profiles`, `files`, `file_shares`, or `storage.objects`.
