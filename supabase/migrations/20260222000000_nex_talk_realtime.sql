create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key,
  display_name text not null check (char_length(display_name) between 2 and 24),
  avatar_url text,
  last_seen timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key,
  user_id uuid not null,
  display_name text not null check (char_length(display_name) between 2 and 24),
  avatar_url text,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now(),
  archived boolean not null default false
);

create index if not exists messages_active_created_at_idx
  on public.messages (created_at desc)
  where archived = false;

alter table public.profiles enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles are publicly readable" on public.profiles;
create policy "profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "anonymous users can create profiles" on public.profiles;
create policy "anonymous users can create profiles"
  on public.profiles for insert
  to anon, authenticated
  with check (true);

drop policy if exists "anonymous users can refresh profiles" on public.profiles;
create policy "anonymous users can refresh profiles"
  on public.profiles for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "messages are publicly readable" on public.messages;
create policy "messages are publicly readable"
  on public.messages for select
  to anon, authenticated
  using (true);

drop policy if exists "anonymous users can send messages" on public.messages;
create policy "anonymous users can send messages"
  on public.messages for insert
  to anon, authenticated
  with check (archived = false);

drop policy if exists "anonymous clients can archive expired messages" on public.messages;
create policy "anonymous clients can archive expired messages"
  on public.messages for update
  to anon, authenticated
  using (created_at < now() - interval '24 hours')
  with check (archived = true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatar images are publicly readable" on storage.objects;
create policy "avatar images are publicly readable"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "anonymous users can upload avatars" on storage.objects;
create policy "anonymous users can upload avatars"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'avatars');

drop policy if exists "anonymous users can replace avatars" on storage.objects;
create policy "anonymous users can replace avatars"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'avatars')
  with check (bucket_id = 'avatars');

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
end
$$;
