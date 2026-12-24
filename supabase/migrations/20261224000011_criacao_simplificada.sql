-- =============================================================================
-- 0011 — Criação de arrecadação em uma etapa só
-- =============================================================================
-- Antes: cadastro → esperar aprovação → só então criar a campanha → nova análise.
-- Agora: a pessoa monta tudo e envia cadastro e campanha juntos.
-- O que NÃO muda: nada é publicado sem análise humana, e publicar continua exigindo
-- cadastro aprovado (transition_campaign) — assim como receber doações (0010).
-- Não apaga dados.
-- =============================================================================

-- "A necessidade" passa a ser opcional: a história já conta isso.
alter table public.campaigns alter column need_description drop not null;

create or replace function private.org_accepts_drafts(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations
    where id = p_org_id and verification_status <> 'suspended' and deleted_at is null
  );
$$;
revoke all on function private.org_accepts_drafts(uuid) from public;
grant execute on function private.org_accepts_drafts(uuid) to authenticated, service_role;

drop policy "campaigns: membros de org aprovada criam" on public.campaigns;
create policy "campaigns: membros criam rascunho" on public.campaigns
  for insert to authenticated
  with check (
    private.is_org_member(organization_id)
    and private.org_accepts_drafts(organization_id)
    and created_by = auth.uid()
  );

create or replace function public.submit_campaign_for_review(p_campaign_id uuid)
returns public.campaign_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign public.campaigns%rowtype;
  v_org_status public.verification_status;
begin
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if v_campaign.id is null then
    raise exception 'Campanha não encontrada.' using errcode = 'P0002';
  end if;
  if not private.is_org_member(v_campaign.organization_id) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  -- O cadastro pode estar em análise ao mesmo tempo; a publicação é que exige aprovação.
  select verification_status into v_org_status from public.organizations
  where id = v_campaign.organization_id and deleted_at is null;
  if v_org_status is null or v_org_status not in ('approved', 'submitted', 'under_review') then
    raise exception 'Complete e envie o cadastro do responsável antes de enviar a campanha.' using errcode = 'P0001';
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

-- Envia cadastro (se ainda não enviado) e campanha na mesma transação: ou vão os dois, ou nenhum.
create or replace function public.submit_fundraiser(p_campaign_id uuid)
returns public.campaign_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_status public.verification_status;
begin
  select c.organization_id, o.verification_status into v_org, v_status
  from public.campaigns c join public.organizations o on o.id = c.organization_id
  where c.id = p_campaign_id;
  if v_org is null then
    raise exception 'Campanha não encontrada.' using errcode = 'P0002';
  end if;
  if not private.is_org_member(v_org) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if v_status in ('draft', 'rejected', 'needs_revalidation', 'expired') then
    perform public.submit_organization_for_review(v_org);
  end if;
  return public.submit_campaign_for_review(p_campaign_id);
end;
$$;
revoke all on function public.submit_fundraiser(uuid) from public, anon, authenticated;
grant execute on function public.submit_fundraiser(uuid) to authenticated;
