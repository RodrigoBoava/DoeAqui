-- =============================================================================
-- 0003 — Categorias de causas e campanhas
-- =============================================================================
-- Categorias são hierárquicas e configuráveis: uma "causa" (ex.: Proteção animal)
-- tem subcategorias (ex.: Castração). Novas causas (crianças, educação, saúde…)
-- entram como dados, sem mudar o esquema.
-- =============================================================================

create table public.campaign_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.campaign_categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) <= 80),
  description text check (char_length(description) <= 500),
  icon text check (char_length(icon) <= 40),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index campaign_categories_parent_idx on public.campaign_categories (parent_id, sort_order);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  category_id uuid not null references public.campaign_categories (id) on delete restrict,
  title text not null check (char_length(title) between 8 and 140),
  summary text not null check (char_length(summary) between 20 and 300),
  story text not null check (char_length(story) between 50 and 20000),
  need_description text not null check (char_length(need_description) between 20 and 5000),
  objective text not null check (char_length(objective) between 10 and 2000),
  goal_amount_cents bigint not null check (goal_amount_cents between 1000 and 100000000000),
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  starts_at timestamptz,
  ends_at timestamptz,
  city text not null check (char_length(city) <= 120),
  state char(2) not null check (state ~ '^[A-Z]{2}$'),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  surplus_policy text not null default
    'Valores excedentes ou não utilizados serão destinados a outras necessidades da mesma organização beneficiária, com registro público, ou a campanha de mesma causa, conforme a Política de Doações.'
    check (char_length(surplus_policy) <= 2000),
  show_donor_count boolean not null default true,
  status public.campaign_status not null default 'draft',
  published_at timestamptz,
  completed_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint campaigns_dates check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create index campaigns_public_idx on public.campaigns (status, published_at desc) where deleted_at is null;
create index campaigns_org_idx on public.campaigns (organization_id);
create index campaigns_category_idx on public.campaigns (category_id);
create index campaigns_location_idx on public.campaigns (state, city);
-- Busca textual em português
create index campaigns_search_idx on public.campaigns using gin (
  to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(city, ''))
);

create trigger campaigns_updated_at before update on public.campaigns
  for each row execute function private.set_updated_at();

-- Histórico de status (append-only)
create table public.campaign_status_history (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  from_status public.campaign_status not null,
  to_status public.campaign_status not null,
  changed_by uuid references auth.users (id),
  reason text check (char_length(reason) <= 4000),
  created_at timestamptz not null default now()
);

create index campaign_status_history_idx on public.campaign_status_history (campaign_id, created_at desc);

create trigger campaign_status_history_immutable
  before update or delete on public.campaign_status_history
  for each row execute function private.prevent_mutation();

create table public.campaign_media (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  kind text not null default 'image' check (kind in ('image', 'video')),
  -- Bucket "campaign-media": {campaign_id}/{uuid}.{ext}
  storage_path text not null unique,
  alt_text text not null check (char_length(alt_text) between 3 and 300),
  -- Declaração de que a imagem é real e autorizada (sem imagens geradas como prova).
  usage_authorized boolean not null check (usage_authorized),
  is_cover boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index campaign_media_campaign_idx on public.campaign_media (campaign_id, sort_order);
create unique index campaign_media_one_cover on public.campaign_media (campaign_id) where is_cover;

create table public.campaign_updates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  body text not null check (char_length(body) between 10 and 10000),
  author_id uuid not null references auth.users (id),
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);

create index campaign_updates_campaign_idx on public.campaign_updates (campaign_id, created_at desc);

create table public.campaign_expense_budgets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  category public.expense_category not null,
  description text not null check (char_length(description) between 3 and 500),
  planned_amount_cents bigint not null check (planned_amount_cents > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index campaign_expense_budgets_idx on public.campaign_expense_budgets (campaign_id);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function private.campaign_is_public(p_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaigns
    where id = p_campaign_id
      and status in ('published', 'paused', 'completed')
      and deleted_at is null
  );
$$;

create or replace function private.campaign_org(p_campaign_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select organization_id from public.campaigns where id = p_campaign_id;
$$;

create or replace function private.campaign_status_of(p_campaign_id uuid)
returns public.campaign_status
language sql
stable
security definer
set search_path = ''
as $$
  select status from public.campaigns where id = p_campaign_id;
$$;

-- -----------------------------------------------------------------------------
-- Integridade
-- -----------------------------------------------------------------------------
create or replace function private.campaigns_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status := 'draft';
  new.published_at := null;
  new.completed_at := null;
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger campaigns_force_draft before insert on public.campaigns
  for each row execute function private.campaigns_before_insert();

create or replace function private.guard_campaign_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.status is distinct from old.status
      or new.published_at is distinct from old.published_at
      or new.completed_at is distinct from old.completed_at
      or new.organization_id is distinct from old.organization_id)
     and coalesce(current_setting('app.workflow', true), '') <> 'campaign' then
    raise exception 'O status da campanha só pode ser alterado pelo fluxo de análise.'
      using errcode = '42501';
  end if;
  -- Meta não pode ser alterada depois de publicada sem passar por nova análise.
  if new.goal_amount_cents is distinct from old.goal_amount_cents
     and old.status not in ('draft')
     and coalesce(current_setting('app.workflow', true), '') <> 'campaign' then
    raise exception 'A meta só pode ser alterada em rascunho.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger campaigns_status_guard before update on public.campaigns
  for each row execute function private.guard_campaign_status();

-- -----------------------------------------------------------------------------
-- Fluxo de campanha
-- -----------------------------------------------------------------------------
create or replace function private.change_campaign_status(
  p_campaign_id uuid,
  p_to public.campaign_status,
  p_reason text
)
returns public.campaign_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.campaign_status;
begin
  select status into v_from from public.campaigns where id = p_campaign_id for update;

  perform set_config('app.workflow', 'campaign', true);
  update public.campaigns
  set status = p_to,
      published_at = case when p_to = 'published' and published_at is null then now() else published_at end,
      completed_at = case when p_to = 'completed' then now() else completed_at end
  where id = p_campaign_id;
  perform set_config('app.workflow', '', true);

  insert into public.campaign_status_history (campaign_id, from_status, to_status, changed_by, reason)
  values (p_campaign_id, v_from, p_to, auth.uid(), p_reason);

  perform private.record_audit('campaign.status_changed', 'campaign', p_campaign_id,
    jsonb_build_object('from', v_from, 'to', p_to));
  return p_to;
end;
$$;

create or replace function public.submit_campaign_for_review(p_campaign_id uuid)
returns public.campaign_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign public.campaigns%rowtype;
begin
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if v_campaign.id is null then
    raise exception 'Campanha não encontrada.' using errcode = 'P0002';
  end if;
  if not private.is_org_member(v_campaign.organization_id) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if not private.org_is_approved(v_campaign.organization_id) then
    raise exception 'A organização precisa estar verificada para enviar campanhas.' using errcode = 'P0001';
  end if;
  if v_campaign.status <> 'draft' then
    raise exception 'Apenas rascunhos podem ser enviados para análise.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.campaign_media where campaign_id = p_campaign_id and kind = 'image') then
    raise exception 'Adicione ao menos uma foto real e autorizada.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.campaign_expense_budgets where campaign_id = p_campaign_id) then
    raise exception 'Informe a destinação planejada (orçamento) da campanha.' using errcode = 'P0001';
  end if;

  return private.change_campaign_status(p_campaign_id, 'submitted', null);
end;
$$;

-- Decisões da equipe. Matriz de transições explícita.
create or replace function public.transition_campaign(
  p_campaign_id uuid,
  p_to public.campaign_status,
  p_reason text default null
)
returns public.campaign_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.campaign_status;
  v_org uuid;
  v_allowed boolean;
  v_member uuid;
begin
  if auth.uid() is null or not private.is_reviewer() then
    raise exception 'Apenas a equipe de análise (com MFA) pode alterar o status.' using errcode = '42501';
  end if;

  select status, organization_id into v_from, v_org from public.campaigns where id = p_campaign_id;
  if v_from is null then
    raise exception 'Campanha não encontrada.' using errcode = 'P0002';
  end if;

  v_allowed := case
    when v_from = 'submitted'    then p_to in ('under_review', 'rejected', 'draft')
    when v_from = 'under_review' then p_to in ('approved', 'rejected', 'draft')
    when v_from = 'approved'     then p_to in ('published', 'cancelled')
    when v_from = 'published'    then p_to in ('paused', 'completed', 'suspended', 'cancelled')
    when v_from = 'paused'       then p_to in ('published', 'completed', 'suspended', 'cancelled')
    when v_from = 'suspended'    then p_to in ('published', 'cancelled', 'completed')
    else false
  end;

  if not v_allowed then
    raise exception 'Transição de % para % não permitida.', v_from, p_to using errcode = 'P0001';
  end if;

  -- "draft" a partir da análise = solicitar alterações.
  if p_to in ('rejected', 'draft', 'suspended', 'cancelled', 'paused')
     and coalesce(trim(p_reason), '') = '' then
    raise exception 'Informe a justificativa.' using errcode = 'P0001';
  end if;

  if p_to = 'published' and not private.org_is_approved(v_org) then
    raise exception 'A organização não está aprovada; a campanha não pode ser publicada.' using errcode = 'P0001';
  end if;

  perform private.change_campaign_status(p_campaign_id, p_to, p_reason);

  for v_member in select user_id from public.organization_members where organization_id = v_org loop
    perform private.notify(v_member, 'campaign.status', 'Atualização na sua campanha',
      coalesce(p_reason, 'O status da sua campanha foi atualizado.'), '/painel/campanhas');
  end loop;

  return p_to;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.campaign_categories enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_status_history enable row level security;
alter table public.campaign_media enable row level security;
alter table public.campaign_updates enable row level security;
alter table public.campaign_expense_budgets enable row level security;

create policy "categories: todos leem ativas" on public.campaign_categories
  for select to anon, authenticated using (is_active or private.is_admin());
create policy "categories: admin cria" on public.campaign_categories
  for insert to authenticated with check (private.is_admin());
create policy "categories: admin edita" on public.campaign_categories
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy "campaigns: públicas quando publicadas" on public.campaigns
  for select to anon, authenticated
  using (
    (status in ('published', 'paused', 'completed') and deleted_at is null)
    or private.is_org_member(organization_id)
    or private.is_staff()
  );

create policy "campaigns: membros de org aprovada criam" on public.campaigns
  for insert to authenticated
  with check (
    private.is_org_member(organization_id)
    and private.org_is_approved(organization_id)
    and created_by = auth.uid()
  );

create policy "campaigns: membros editam rascunho" on public.campaigns
  for update to authenticated
  using (private.is_org_member(organization_id) and status = 'draft')
  with check (private.is_org_member(organization_id) and status = 'draft');

create policy "status_history: membros e equipe leem" on public.campaign_status_history
  for select to authenticated
  using (private.is_org_member(private.campaign_org(campaign_id)) or private.is_staff());

create policy "media: pública com a campanha" on public.campaign_media
  for select to anon, authenticated
  using (
    private.campaign_is_public(campaign_id)
    or private.is_org_member(private.campaign_org(campaign_id))
    or private.is_staff()
  );
create policy "media: membros adicionam em rascunho" on public.campaign_media
  for insert to authenticated
  with check (
    private.is_org_member(private.campaign_org(campaign_id))
    and private.campaign_status_of(campaign_id) = 'draft'
    and storage_path like campaign_id::text || '/%'
  );
create policy "media: membros removem em rascunho" on public.campaign_media
  for delete to authenticated
  using (
    private.is_org_member(private.campaign_org(campaign_id))
    and private.campaign_status_of(campaign_id) = 'draft'
  );

create policy "updates: públicas com a campanha" on public.campaign_updates
  for select to anon, authenticated
  using (
    (is_public and private.campaign_is_public(campaign_id))
    or private.is_org_member(private.campaign_org(campaign_id))
    or private.is_staff()
  );
create policy "updates: membros publicam após aprovação" on public.campaign_updates
  for insert to authenticated
  with check (
    private.is_org_member(private.campaign_org(campaign_id))
    and private.campaign_status_of(campaign_id) in ('published', 'paused', 'completed')
    and author_id = auth.uid()
  );

create policy "budgets: públicos com a campanha" on public.campaign_expense_budgets
  for select to anon, authenticated
  using (
    private.campaign_is_public(campaign_id)
    or private.is_org_member(private.campaign_org(campaign_id))
    or private.is_staff()
  );
create policy "budgets: membros editam em rascunho" on public.campaign_expense_budgets
  for all to authenticated
  using (
    private.is_org_member(private.campaign_org(campaign_id))
    and private.campaign_status_of(campaign_id) = 'draft'
  )
  with check (
    private.is_org_member(private.campaign_org(campaign_id))
    and private.campaign_status_of(campaign_id) = 'draft'
  );
