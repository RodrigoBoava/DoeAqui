-- =============================================================================
-- 0009 — Correções da auditoria de 23/12/2026
-- =============================================================================
-- Não apaga dados. Pode ser aplicada em banco vazio ou com campanhas existentes.
--   1. Busca de campanhas por título, resumo e cidade, usando índice.
--   2. Troca de CPF/CNPJ/dados bancários de cadastro aprovado exige nova análise.
--   3. Estorno recusado pelo gateway pode ser marcado como falho (libera o valor).
-- =============================================================================

-- 1. Busca -------------------------------------------------------------------
alter table public.campaigns add column search_vector tsvector
  generated always as (
    to_tsvector('portuguese'::regconfig,
      coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(city, ''))
  ) stored;

drop index if exists public.campaigns_search_idx;
create index campaigns_search_idx on public.campaigns using gin (search_vector);
grant select (search_vector) on public.campaigns to anon;

-- 2. Dados de identificação e de recebimento ----------------------------------
-- Antes: quem tomasse a conta de um beneficiário aprovado trocava a chave PIX sem
-- registro nem nova conferência.
create or replace function private.guard_private_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.verification_status;
  v_changed boolean;
begin
  v_changed :=
    new.cnpj is distinct from old.cnpj
    or new.responsible_cpf is distinct from old.responsible_cpf
    or exists (
      select 1 from unnest(array['bank', 'agency', 'account', 'pix_key']) as k
      where coalesce(new.bank_account ->> k, '') <> coalesce(old.bank_account ->> k, '')
    );
  -- auth.uid() nulo = manutenção pelo servidor.
  if not v_changed or auth.uid() is null then
    return new;
  end if;

  select verification_status into v_status
  from public.organizations where id = new.organization_id for update;

  if v_status in ('submitted', 'under_review', 'suspended') then
    raise exception 'CPF, CNPJ e dados bancários não podem ser alterados durante a análise ou suspensão.'
      using errcode = '42501';
  end if;

  -- Só o fato é auditado, nunca os valores.
  perform private.record_audit('organization.private_details_changed', 'organization',
    new.organization_id, jsonb_build_object('status', v_status));

  if v_status = 'approved' then
    perform set_config('app.workflow', 'organization', true);
    update public.organizations set verification_status = 'needs_revalidation'
    where id = new.organization_id;
    perform set_config('app.workflow', '', true);

    insert into public.organization_verifications
      (organization_id, from_status, to_status, decided_by, message_to_beneficiary)
    values (new.organization_id, 'approved', 'needs_revalidation', auth.uid(),
      'Você alterou CPF, CNPJ ou dados bancários. Por segurança, envie o cadastro para uma nova análise.');
  end if;
  return new;
end;
$$;

revoke all on function private.guard_private_details() from public;

create trigger organization_private_details_guard before update on public.organization_private_details
  for each row execute function private.guard_private_details();

-- 3. Estorno recusado ---------------------------------------------------------
create or replace function public.mark_refund_failed(p_refund_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) altera estornos.' using errcode = '42501';
  end if;
  update public.refunds set status = 'failed' where id = p_refund_id and status = 'requested';
  if not found then
    raise exception 'Estorno em aberto não encontrado.' using errcode = 'P0002';
  end if;
  perform private.record_audit('refund.failed', 'refund', p_refund_id, '{}'::jsonb);
end;
$$;

revoke all on function public.mark_refund_failed(uuid) from public, anon;
grant execute on function public.mark_refund_failed(uuid) to authenticated;
