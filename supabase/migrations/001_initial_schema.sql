-- Abhinav Cloud — Safe, Idempotent Supabase Schema, Storage & RLS Migration
-- Preserves any existing tables and data while adding missing columns, constraints, and policies.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Private Owner Helper
--    Enforces single-owner private vault access for abhinavmail908@gmail.com.
--    To open the platform to multi-user accounts while preserving strict per-user
--    isolation (auth.uid() = user_id), replace the body with: SELECT true;
-- ---------------------------------------------------------------------------
create or replace function public.is_private_owner()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'abhinavmail908@gmail.com';
$$;

-- ---------------------------------------------------------------------------
-- 2. Shared updated_at Trigger Function
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. profiles Table
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists created_at timestamptz not null default timezone('utc', now());
alter table public.profiles add column if not exists updated_at timestamptz not null default timezone('utc', now());

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile when a new user registers in Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 4. files Table
-- ---------------------------------------------------------------------------
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null,
  storage_path text not null,
  file_size bigint not null default 0,
  mime_type text not null default 'application/octet-stream',
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.files add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.files add column if not exists filename text;
alter table public.files add column if not exists storage_path text;
alter table public.files add column if not exists file_size bigint not null default 0;
alter table public.files add column if not exists mime_type text not null default 'application/octet-stream';
alter table public.files add column if not exists deleted_at timestamptz;
alter table public.files add column if not exists created_at timestamptz not null default timezone('utc', now());
alter table public.files add column if not exists updated_at timestamptz not null default timezone('utc', now());

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'files_file_size_check'
  ) then
    alter table public.files
      add constraint files_file_size_check check (file_size >= 0 and file_size <= 104857600);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'files_storage_path_key'
  ) then
    alter table public.files
      add constraint files_storage_path_key unique (storage_path);
  end if;
end $$;

create index if not exists files_user_id_created_at_idx
  on public.files (user_id, created_at desc);

create index if not exists files_user_id_deleted_at_idx
  on public.files (user_id, deleted_at);

drop trigger if exists set_files_updated_at on public.files;
create trigger set_files_updated_at
  before update on public.files
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. file_shares Table
-- ---------------------------------------------------------------------------
create table if not exists public.file_shares (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.file_shares add column if not exists file_id uuid references public.files(id) on delete cascade;
alter table public.file_shares add column if not exists user_id uuid references auth.users(id) on delete cascade;
alter table public.file_shares add column if not exists token_hash text;
alter table public.file_shares add column if not exists expires_at timestamptz;
alter table public.file_shares add column if not exists revoked_at timestamptz;
alter table public.file_shares add column if not exists created_at timestamptz not null default timezone('utc', now());

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'file_shares_token_hash_key'
  ) then
    alter table public.file_shares
      add constraint file_shares_token_hash_key unique (token_hash);
  end if;
end $$;

create index if not exists file_shares_token_hash_idx
  on public.file_shares (token_hash);

create index if not exists file_shares_user_id_created_at_idx
  on public.file_shares (user_id, created_at desc);

create index if not exists file_shares_file_id_idx
  on public.file_shares (file_id);

-- ---------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.files enable row level security;
alter table public.file_shares enable row level security;

-- profiles policies
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id and public.is_private_owner());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id and public.is_private_owner());

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id and public.is_private_owner())
  with check (auth.uid() = id and public.is_private_owner());

-- files policies
drop policy if exists "Users can read own files" on public.files;
create policy "Users can read own files"
  on public.files for select
  to authenticated
  using (auth.uid() = user_id and public.is_private_owner());

drop policy if exists "Users can insert own files" on public.files;
create policy "Users can insert own files"
  on public.files for insert
  to authenticated
  with check (auth.uid() = user_id and public.is_private_owner());

drop policy if exists "Users can update own files" on public.files;
create policy "Users can update own files"
  on public.files for update
  to authenticated
  using (auth.uid() = user_id and public.is_private_owner())
  with check (auth.uid() = user_id and public.is_private_owner());

drop policy if exists "Users can delete own files" on public.files;
create policy "Users can delete own files"
  on public.files for delete
  to authenticated
  using (auth.uid() = user_id and public.is_private_owner());

-- file_shares policies
drop policy if exists "Users can read own shares" on public.file_shares;
create policy "Users can read own shares"
  on public.file_shares for select
  to authenticated
  using (auth.uid() = user_id and public.is_private_owner());

drop policy if exists "Users can create shares for own files" on public.file_shares;
create policy "Users can create shares for own files"
  on public.file_shares for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_private_owner()
    and exists (
      select 1 from public.files f
      where f.id = file_id
        and f.user_id = auth.uid()
        and f.deleted_at is null
    )
  );

drop policy if exists "Users can update own shares" on public.file_shares;
create policy "Users can update own shares"
  on public.file_shares for update
  to authenticated
  using (auth.uid() = user_id and public.is_private_owner())
  with check (auth.uid() = user_id and public.is_private_owner());

drop policy if exists "Users can delete own shares" on public.file_shares;
create policy "Users can delete own shares"
  on public.file_shares for delete
  to authenticated
  using (auth.uid() = user_id and public.is_private_owner());

-- ---------------------------------------------------------------------------
-- 7. Private Storage Bucket & Storage RLS Policies (cloud-files, max 100 MB)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('cloud-files', 'cloud-files', false, 104857600)
on conflict (id) do update
set public = false,
    file_size_limit = 104857600;

drop policy if exists "Users can read own storage objects" on storage.objects;
create policy "Users can read own storage objects"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'cloud-files'
    and auth.uid() is not null
    and public.is_private_owner()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload own storage objects" on storage.objects;
create policy "Users can upload own storage objects"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'cloud-files'
    and auth.uid() is not null
    and public.is_private_owner()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own storage objects" on storage.objects;
create policy "Users can update own storage objects"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'cloud-files'
    and auth.uid() is not null
    and public.is_private_owner()
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'cloud-files'
    and auth.uid() is not null
    and public.is_private_owner()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own storage objects" on storage.objects;
create policy "Users can delete own storage objects"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'cloud-files'
    and auth.uid() is not null
    and public.is_private_owner()
    and (storage.foldername(name))[1] = auth.uid()::text
  );
