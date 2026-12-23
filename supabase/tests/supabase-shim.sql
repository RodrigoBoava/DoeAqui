-- =============================================================================
-- Réplica mínima do ambiente Supabase para testes em Postgres puro.
-- NÃO aplicar no Supabase (ele já possui estes objetos).
-- Reproduz: papéis anon/authenticated/service_role, auth.users, auth.uid(),
-- auth.jwt() e storage.buckets/objects com RLS.
-- =============================================================================

-- Papéis valem para o servidor inteiro, e os arquivos de teste rodam em paralelo: num Postgres
-- recém-criado (CI), dois deles podem tentar criar o mesmo papel ao mesmo tempo.
do $$
declare
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated', 'service_role bypassrls'] loop
    begin
      execute 'create role ' || split_part(v_role, ' ', 1) || ' nologin noinherit ' || split_part(v_role, ' ', 2);
    exception when duplicate_object or unique_violation then
      null; -- já existe
    end;
  end loop;
end;
$$;

create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key,
  email text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid;
$$;

grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now(),
  unique (bucket_id, name)
);

alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;