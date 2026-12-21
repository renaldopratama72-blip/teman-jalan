-- Teman Jalan: skema perjalanan bersama.
-- Jalankan di Supabase → SQL Editor. Aman dijalankan ulang.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null,
  name text not null
);

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.trip_members (
  trip_id uuid not null references public.trips on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (trip_id, user_id)
);

-- Semua isi perjalanan (tempat, jadwal, hari, daerah, kesan, foto) sebagai baris JSON.
create table if not exists public.items (
  trip_id uuid not null references public.trips on delete cascade,
  kind text not null,
  id text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (trip_id, kind, id)
);
create index if not exists items_trip_updated on public.items (trip_id, updated_at);

create or replace function public.items_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items
  for each row execute function public.items_touch();

create or replace function public.is_trip_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trip_members where trip_id = t and user_id = auth.uid())
$$;

create or replace function public.is_trip_member_text(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trip_members where trip_id::text = t and user_id = auth.uid())
$$;

alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.items enable row level security;

drop policy if exists "profil sendiri dan teman" on public.profiles;
create policy "profil sendiri dan teman" on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from public.trip_members a join public.trip_members b on a.trip_id = b.trip_id
    where a.user_id = auth.uid() and b.user_id = profiles.id)
);

drop policy if exists "anggota lihat perjalanan" on public.trips;
create policy "anggota lihat perjalanan" on public.trips for select to authenticated using (public.is_trip_member(id));

drop policy if exists "anggota lihat anggota" on public.trip_members;
create policy "anggota lihat anggota" on public.trip_members for select to authenticated using (public.is_trip_member(trip_id));

drop policy if exists "anggota baca isi" on public.items;
create policy "anggota baca isi" on public.items for select to authenticated using (public.is_trip_member(trip_id));
drop policy if exists "anggota tambah isi" on public.items;
create policy "anggota tambah isi" on public.items for insert to authenticated with check (public.is_trip_member(trip_id));
drop policy if exists "anggota ubah isi" on public.items;
create policy "anggota ubah isi" on public.items for update to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));

-- Foto disimpan di bucket privat "photos", folder per perjalanan: <trip_id>/<foto>.jpg
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
  on conflict (id) do nothing;

drop policy if exists "anggota baca foto" on storage.objects;
create policy "anggota baca foto" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_trip_member_text((storage.foldername(name))[1]));
drop policy if exists "anggota unggah foto" on storage.objects;
create policy "anggota unggah foto" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_trip_member_text((storage.foldername(name))[1]));
drop policy if exists "anggota ganti foto" on storage.objects;
create policy "anggota ganti foto" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.is_trip_member_text((storage.foldername(name))[1]));
drop policy if exists "anggota hapus foto" on storage.objects;
create policy "anggota hapus foto" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_trip_member_text((storage.foldername(name))[1]));

-- Perubahan langsung muncul di HP teman jalan.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'items') then
    alter publication supabase_realtime add table public.items;
  end if;
end $$;
