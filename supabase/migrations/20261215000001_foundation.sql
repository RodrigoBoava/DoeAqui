-- =============================================================================
-- 0001 — Fundação: schemas, enums, perfis, papéis, auditoria, LGPD, configurações
-- =============================================================================
-- Convenções:
--   * PK UUID (gen_random_uuid()).
--   * Dinheiro sempre em BIGINT (centavos). Nunca float/numeric para valores.
--   * Datas em timestamptz (UTC). A apresentação converte para America/Sao_Paulo.
--   * Regras sensíveis ficam em funções SECURITY DEFINER no schema "private",
--     com search_path vazio, e nunca em verificações apenas de frontend.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Enums de domínio
-- -----------------------------------------------------------------------------
create type public.organization_type as enum ('canil', 'ong', 'protetor_independente', 'outro');

create type public.verification_status as enum (
  'draft', 'submitted', 'under_review', 'approved',
  'rejected', 'suspended', 'expired', 'needs_revalidation'
);

create type public.campaign_status as enum (
  'draft', 'submitted', 'under_review', 'approved', 'published',
  'paused', 'completed', 'rejected', 'suspended', 'cancelled'
);

create type public.payment_status as enum (
  'created', 'pending', 'paid', 'failed', 'cancelled',
  'refunded', 'partially_refunded', 'charged_back', 'expired'
);

create type public.payment_method as enum ('pix', 'credit_card');

create type public.ledger_entry_type as enum (
  'donation', 'gateway_fee', 'refund', 'chargeback',
  'expense', 'payout', 'adjustment', 'reversal'
);

create type public.ledger_entry_status as enum ('pending', 'confirmed', 'cancelled');

create type public.expense_category as enum (
  'alimentacao', 'medicamentos', 'consultas_veterinarias', 'cirurgias',
  'transporte', 'abrigo', 'equipamentos', 'materiais', 'castracao', 'outras'
);

create type public.expense_status as enum ('draft', 'submitted', 'approved', 'rejected', 'cancelled');

create type public.payout_status as enum (
  'requested', 'approved', 'rejected', 'paid', 'failed', 'cancelled'
);

create type public.complaint_status as enum ('open', 'investigating', 'resolved', 'dismissed');

create type public.webhook_processing_status as enum ('received', 'processed', 'ignored', 'failed');

-- -----------------------------------------------------------------------------
-- Utilitário: updated_at automático
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Perfis (1:1 com auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 160),
  display_name text check (char_length(display_name) <= 80),
  phone text check (char_length(phone) <= 30),
  avatar_url text,
  donate_anonymously_by_default boolean not null default false,
  accepts_email_updates boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Cria o perfil automaticamente quando um usuário é criado no Supabase Auth.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Papéis
--   admin       → gestão de usuários, papéis e configurações
--   reviewer    → análise de beneficiários e campanhas
--   finance     → aprovação de despesas, repasses, conciliação
--   beneficiary → atribuído a membros de organizações aprovadas
--   donor       → padrão para qualquer usuário autenticado (implícito)
-- A separação reviewer/finance atende à segregação de funções.
-- -----------------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]+$'),
  name text not null,
  description text,
  is_staff boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete restrict,
  granted_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create index user_roles_role_idx on public.user_roles (role_id);

-- -----------------------------------------------------------------------------
-- Helpers de autorização (usados pelas políticas RLS)
-- -----------------------------------------------------------------------------

-- O usuário concluiu MFA nesta sessão? (Supabase grava "aal2" no JWT)
create or replace function private.has_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false);
$$;

-- Possui o papel, independentemente de MFA.
create or replace function private.has_role_raw(role_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = auth.uid() and r.code = role_code
  );
$$;

-- Papéis de equipe SÓ valem com MFA concluído (MFA obrigatório na área admin).
create or replace function private.has_role(role_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when role_code in ('admin', 'reviewer', 'finance')
      then private.has_role_raw(role_code) and private.has_mfa()
    else private.has_role_raw(role_code)
  end;
$$;

create or replace function private.is_admin()
returns boolean language sql stable set search_path = ''
as $$ select private.has_role('admin'); $$;

create or replace function private.is_reviewer()
returns boolean language sql stable set search_path = ''
as $$ select private.has_role('reviewer') or private.has_role('admin'); $$;

-- Aprovação financeira exige papel "finance" explícito (admin NÃO herda).
create or replace function private.is_finance()
returns boolean language sql stable set search_path = ''
as $$ select private.has_role('finance'); $$;

create or replace function private.is_staff()
returns boolean language sql stable set search_path = ''
as $$ select private.is_admin() or private.is_reviewer() or private.is_finance(); $$;

-- -----------------------------------------------------------------------------
-- Auditoria (append-only)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  -- Nunca grave CPF, documentos, dados bancários ou payloads crus aqui.
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id, created_at desc);

create or replace function private.prevent_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Registros de % são imutáveis (operação % bloqueada).', tg_table_name, tg_op
    using errcode = 'P0001';
end;
$$;

create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function private.prevent_mutation();

create or replace function private.record_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

-- Auditoria de mudanças de papéis
create or replace function private.audit_user_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.record_audit('role.granted', 'user', new.user_id,
      jsonb_build_object('role_id', new.role_id));
    return new;
  else
    perform private.record_audit('role.revoked', 'user', old.user_id,
      jsonb_build_object('role_id', old.role_id));
    return old;
  end if;
end;
$$;

create trigger user_roles_audit
  after insert or delete on public.user_roles
  for each row execute function private.audit_user_roles();

-- -----------------------------------------------------------------------------
-- Configurações da plataforma
-- -----------------------------------------------------------------------------
create table public.platform_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null,
  is_public boolean not null default false,
  description text,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- LGPD: consentimentos e solicitações de titulares
-- -----------------------------------------------------------------------------
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  consent_type text not null check (consent_type in (
    'terms_of_use', 'privacy_policy', 'donation_policy',
    'marketing_email', 'beneficiary_declaration', 'image_authorization'
  )),
  document_version text not null,
  granted boolean not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index consents_user_idx on public.consents (user_id, consent_type);

create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  contact_email text not null check (char_length(contact_email) <= 254),
  request_type text not null check (request_type in (
    'access', 'correction', 'deletion', 'portability', 'consent_revocation', 'information'
  )),
  details text check (char_length(details) <= 4000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'rejected')),
  handled_by uuid references auth.users (id),
  response_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger privacy_requests_updated_at before update on public.privacy_requests
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Notificações
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

create or replace function private.notify(
  p_user_id uuid, p_type text, p_title text, p_body text, p_link text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user_id, p_type, p_title, p_body, p_link);
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.platform_settings enable row level security;
alter table public.consents enable row level security;
alter table public.privacy_requests enable row level security;
alter table public.notifications enable row level security;

create policy "profiles: dono lê o próprio" on public.profiles
  for select to authenticated using (id = auth.uid() or private.is_staff());
create policy "profiles: dono atualiza o próprio" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "roles: autenticados leem" on public.roles
  for select to authenticated using (true);

create policy "user_roles: lê os próprios ou admin" on public.user_roles
  for select to authenticated using (user_id = auth.uid() or private.is_admin());
create policy "user_roles: admin concede" on public.user_roles
  for insert to authenticated with check (private.is_admin() and granted_by = auth.uid());
create policy "user_roles: admin revoga" on public.user_roles
  for delete to authenticated using (private.is_admin() and user_id <> auth.uid());

create policy "audit_logs: admin lê" on public.audit_logs
  for select to authenticated using (private.is_admin());

create policy "settings: públicas para todos" on public.platform_settings
  for select to anon, authenticated using (is_public or private.is_admin());
create policy "settings: admin altera" on public.platform_settings
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy "consents: dono lê" on public.consents
  for select to authenticated using (user_id = auth.uid() or private.is_admin());
create policy "consents: dono registra" on public.consents
  for insert to authenticated with check (user_id = auth.uid());

create policy "privacy_requests: titular ou equipe lê" on public.privacy_requests
  for select to authenticated using (user_id = auth.uid() or private.is_admin());
create policy "privacy_requests: qualquer pessoa abre" on public.privacy_requests
  for insert to anon, authenticated
  with check ((user_id is null or user_id = auth.uid()) and status = 'open' and handled_by is null);
create policy "privacy_requests: admin trata" on public.privacy_requests
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy "notifications: dono lê" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications: dono marca como lida" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
