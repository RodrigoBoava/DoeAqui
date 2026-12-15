-- =============================================================================
-- 0002 — Beneficiários (canis, ONGs, protetores independentes) e verificação
-- =============================================================================
-- Separação público x privado:
--   organizations                 → dados exibíveis publicamente (após aprovação)
--   organization_private_details  → CNPJ, CPF, endereço, dados bancários (NUNCA públicos)
-- O RLS é por linha, não por coluna; por isso dados sensíveis ficam em outra tabela.
-- =============================================================================

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  public_name text not null check (char_length(public_name) between 2 and 160),
  type public.organization_type not null,
  description text check (char_length(description) <= 5000),
  city text not null check (char_length(city) <= 120),
  state char(2) not null check (state ~ '^[A-Z]{2}$'),
  website text check (char_length(website) <= 300),
  social_links jsonb not null default '{}'::jsonb,
  logo_path text,
  verification_status public.verification_status not null default 'draft',
  verified_at timestamptz,
  verification_expires_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index organizations_status_idx on public.organizations (verification_status) where deleted_at is null;
create index organizations_location_idx on public.organizations (state, city);

create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();

create table public.organization_private_details (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  legal_name text check (char_length(legal_name) <= 200),
  -- Somente dígitos. Validação de dígito verificador é feita na aplicação (Zod).
  cnpj text check (cnpj ~ '^[0-9]{14}$'),
  responsible_name text check (char_length(responsible_name) <= 160),
  responsible_cpf text check (responsible_cpf ~ '^[0-9]{11}$'),
  contact_email text check (char_length(contact_email) <= 254),
  contact_phone text check (char_length(contact_phone) <= 30),
  -- Endereço privado, usado apenas na análise.
  private_address jsonb not null default '{}'::jsonb,
  -- Dados bancários para verificação/repasse. Ver PENDENCIAS.md (criptografia em repouso via Vault).
  bank_account jsonb not null default '{}'::jsonb,
  activity_references text check (char_length(activity_references) <= 4000),
  -- Protetores independentes: declaração de atuação sem CNPJ.
  independent_declaration_accepted_at timestamptz,
  updated_at timestamptz not null default now()
);

create trigger organization_private_details_updated_at before update on public.organization_private_details
  for each row execute function private.set_updated_at();

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  member_role text not null default 'editor' check (member_role in ('owner', 'manager', 'editor')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index organization_members_user_idx on public.organization_members (user_id);

create table public.organization_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  document_type text not null check (document_type in (
    'cnpj_card', 'bylaws', 'board_minutes', 'responsible_id', 'proof_of_address',
    'bank_proof', 'activity_evidence', 'veterinary_partnership', 'other'
  )),
  -- Caminho no bucket privado "organization-documents": {organization_id}/{uuid}.{ext}
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) <= 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  review_status text not null default 'pending' check (review_status in ('pending', 'accepted', 'rejected')),
  uploaded_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create index organization_documents_org_idx on public.organization_documents (organization_id);

-- Histórico de verificação (append-only). internal_note nunca é exposta ao beneficiário.
create table public.organization_verifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  from_status public.verification_status not null,
  to_status public.verification_status not null,
  decided_by uuid references auth.users (id),
  message_to_beneficiary text check (char_length(message_to_beneficiary) <= 4000),
  internal_note text check (char_length(internal_note) <= 4000),
  created_at timestamptz not null default now()
);

create index organization_verifications_org_idx on public.organization_verifications (organization_id, created_at desc);

create trigger organization_verifications_immutable
  before update or delete on public.organization_verifications
  for each row execute function private.prevent_mutation();

-- -----------------------------------------------------------------------------
-- Helpers de pertencimento
-- -----------------------------------------------------------------------------
create or replace function private.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org_id and user_id = auth.uid()
  );
$$;

create or replace function private.can_manage_org(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org_id and user_id = auth.uid()
      and member_role in ('owner', 'manager')
  );
$$;

create or replace function private.org_is_approved(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations
    where id = p_org_id and verification_status = 'approved' and deleted_at is null
  );
$$;

-- -----------------------------------------------------------------------------
-- Triggers de integridade
-- -----------------------------------------------------------------------------

-- Na criação: status sempre draft, criador vira owner.
create or replace function private.organizations_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.verification_status := 'draft';
  new.verified_at := null;
  new.verification_expires_at := null;
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger organizations_force_draft before insert on public.organizations
  for each row execute function private.organizations_before_insert();

create or replace function private.organizations_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.organization_members (organization_id, user_id, member_role)
  values (new.id, new.created_by, 'owner')
  on conflict do nothing;
  insert into public.organization_private_details (organization_id)
  values (new.id)
  on conflict do nothing;
  perform private.record_audit('organization.created', 'organization', new.id, '{}'::jsonb);
  return new;
end;
$$;

create trigger organizations_owner after insert on public.organizations
  for each row execute function private.organizations_after_insert();

-- O status de verificação só muda pelas funções de fluxo (que ligam a flag de sessão).
create or replace function private.guard_organization_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.verification_status is distinct from old.verification_status
      or new.verified_at is distinct from old.verified_at
      or new.verification_expires_at is distinct from old.verification_expires_at)
     and coalesce(current_setting('app.workflow', true), '') <> 'organization' then
    raise exception 'O status de verificação só pode ser alterado pelo fluxo de análise.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger organizations_status_guard before update on public.organizations
  for each row execute function private.guard_organization_status();

-- -----------------------------------------------------------------------------
-- Fluxo de verificação
-- -----------------------------------------------------------------------------

-- Beneficiário envia para análise (draft / rejected / needs_revalidation / expired → submitted)
create or replace function public.submit_organization_for_review(p_organization_id uuid)
returns public.verification_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.verification_status;
  v_docs integer;
begin
  if not private.can_manage_org(p_organization_id) then
    raise exception 'Sem permissão para esta organização.' using errcode = '42501';
  end if;

  select verification_status into v_status
  from public.organizations where id = p_organization_id for update;

  if v_status not in ('draft', 'rejected', 'needs_revalidation', 'expired') then
    raise exception 'Não é possível enviar para análise a partir do status %.', v_status
      using errcode = 'P0001';
  end if;

  select count(*) into v_docs from public.organization_documents
  where organization_id = p_organization_id;
  if v_docs = 0 then
    raise exception 'Envie ao menos um documento comprobatório antes de solicitar a análise.'
      using errcode = 'P0001';
  end if;

  -- Organizações precisam de CNPJ; protetores independentes, de CPF do responsável + declaração.
  if not exists (
    select 1
    from public.organization_private_details d
    join public.organizations o on o.id = d.organization_id
    where d.organization_id = p_organization_id
      and (
        (o.type = 'protetor_independente'
          and d.responsible_cpf is not null
          and d.independent_declaration_accepted_at is not null)
        or (o.type <> 'protetor_independente' and d.cnpj is not null)
      )
  ) then
    raise exception 'Dados de identificação incompletos (CNPJ, ou CPF + declaração para protetor independente).'
      using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'organization', true);
  update public.organizations set verification_status = 'submitted' where id = p_organization_id;
  perform set_config('app.workflow', '', true);

  insert into public.organization_verifications (organization_id, from_status, to_status, decided_by)
  values (p_organization_id, v_status, 'submitted', auth.uid());

  perform private.record_audit('organization.submitted', 'organization', p_organization_id, '{}'::jsonb);
  return 'submitted';
end;
$$;

-- Equipe de análise decide. A aprovação é sempre humana (exige auth.uid() de revisor com MFA).
create or replace function public.review_organization(
  p_organization_id uuid,
  p_to_status public.verification_status,
  p_message_to_beneficiary text default null,
  p_internal_note text default null
)
returns public.verification_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.verification_status;
  v_allowed boolean;
  v_owner uuid;
begin
  if auth.uid() is null or not private.is_reviewer() then
    raise exception 'Apenas a equipe de análise (com MFA) pode decidir verificações.' using errcode = '42501';
  end if;

  select verification_status into v_from
  from public.organizations where id = p_organization_id for update;
  if v_from is null then
    raise exception 'Organização não encontrada.' using errcode = 'P0002';
  end if;

  v_allowed := case
    when v_from = 'submitted'          then p_to_status in ('under_review', 'rejected')
    when v_from = 'under_review'       then p_to_status in ('approved', 'rejected', 'needs_revalidation')
    when v_from = 'approved'           then p_to_status in ('suspended', 'needs_revalidation', 'expired')
    when v_from = 'suspended'          then p_to_status in ('under_review', 'rejected')
    when v_from = 'needs_revalidation' then p_to_status in ('suspended')
    else false
  end;

  if not v_allowed then
    raise exception 'Transição de % para % não permitida.', v_from, p_to_status using errcode = 'P0001';
  end if;

  if p_to_status in ('rejected', 'suspended', 'needs_revalidation')
     and coalesce(trim(p_message_to_beneficiary), '') = '' then
    raise exception 'Informe a justificativa para o beneficiário.' using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'organization', true);
  update public.organizations
  set verification_status = p_to_status,
      verified_at = case when p_to_status = 'approved' then now() else verified_at end,
      verification_expires_at = case when p_to_status = 'approved' then now() + interval '1 year'
                                     else verification_expires_at end
  where id = p_organization_id;
  perform set_config('app.workflow', '', true);

  insert into public.organization_verifications
    (organization_id, from_status, to_status, decided_by, message_to_beneficiary, internal_note)
  values (p_organization_id, v_from, p_to_status, auth.uid(), p_message_to_beneficiary, p_internal_note);

  perform private.record_audit('organization.reviewed', 'organization', p_organization_id,
    jsonb_build_object('from', v_from, 'to', p_to_status));

  for v_owner in
    select user_id from public.organization_members where organization_id = p_organization_id
  loop
    perform private.notify(v_owner, 'organization.status',
      'Atualização na verificação do seu cadastro',
      coalesce(p_message_to_beneficiary, 'O status do seu cadastro foi atualizado.'),
      '/painel/organizacao');
  end loop;

  return p_to_status;
end;
$$;

-- Histórico visível ao beneficiário (sem nota interna).
create or replace function public.get_organization_verification_history(p_organization_id uuid)
returns table (
  from_status public.verification_status,
  to_status public.verification_status,
  message_to_beneficiary text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.is_org_member(p_organization_id) or private.is_staff()) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return query
    select v.from_status, v.to_status, v.message_to_beneficiary, v.created_at
    from public.organization_verifications v
    where v.organization_id = p_organization_id
    order by v.created_at desc;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.organization_private_details enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_documents enable row level security;
alter table public.organization_verifications enable row level security;

create policy "organizations: públicas quando aprovadas" on public.organizations
  for select to anon, authenticated
  using (
    (verification_status = 'approved' and deleted_at is null)
    or created_by = auth.uid()   -- necessário para INSERT ... RETURNING (vínculo é criado depois)
    or private.is_org_member(id)
    or private.is_staff()
  );

create policy "organizations: usuário cria" on public.organizations
  for insert to authenticated with check (created_by = auth.uid());

create policy "organizations: gestores editam" on public.organizations
  for update to authenticated
  using (private.can_manage_org(id) and verification_status <> 'suspended')
  with check (private.can_manage_org(id));

create policy "private_details: só membros gestores e equipe" on public.organization_private_details
  for select to authenticated
  using (private.can_manage_org(organization_id) or private.is_reviewer() or private.is_finance());

create policy "private_details: gestores editam" on public.organization_private_details
  for update to authenticated
  using (private.can_manage_org(organization_id))
  with check (private.can_manage_org(organization_id));

create policy "members: membros e equipe leem" on public.organization_members
  for select to authenticated
  using (user_id = auth.uid() or private.is_org_member(organization_id) or private.is_staff());

create policy "members: owner adiciona" on public.organization_members
  for insert to authenticated
  with check (private.can_manage_org(organization_id) and member_role <> 'owner');

create policy "members: owner remove (exceto a si)" on public.organization_members
  for delete to authenticated
  using (private.can_manage_org(organization_id) and member_role <> 'owner');

create policy "documents: membros e analistas leem" on public.organization_documents
  for select to authenticated
  using (private.is_org_member(organization_id) or private.is_reviewer());

create policy "documents: membros enviam" on public.organization_documents
  for insert to authenticated
  with check (
    private.is_org_member(organization_id)
    and uploaded_by = auth.uid()
    and review_status = 'pending'
    and storage_path like organization_id::text || '/%'
  );

create policy "documents: analistas marcam revisão" on public.organization_documents
  for update to authenticated
  using (private.is_reviewer()) with check (private.is_reviewer());

-- organization_verifications: só equipe lê direto (beneficiário usa a função sem nota interna).
create policy "verifications: equipe lê" on public.organization_verifications
  for select to authenticated using (private.is_staff());
