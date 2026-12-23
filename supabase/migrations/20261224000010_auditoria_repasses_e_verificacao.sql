-- =============================================================================
-- 0010 — Segunda auditoria: repasses, verificação, comprovantes e limite de uso
-- =============================================================================
-- Não apaga dados nem altera colunas existentes. Pode ser aplicada com campanhas ativas.
--   1. Campanha de beneficiário sem verificação válida não recebe NOVAS doações.
--   2. Repasse só é aprovado com cadastro aprovado; repasse aprovado pode ser cancelado.
--   3. Trocar o nome público de cadastro aprovado exige nova análise (como já ocorre com o PIX).
--   4. Comprovante de despesa precisa estar na pasta da própria campanha.
--   5. Mudanças em platform_settings ficam na auditoria.
--   6. Limite de tentativas compartilhado entre os servidores.
--   7. Índices para chaves estrangeiras usadas em consultas.
-- =============================================================================

-- 1. Doações ------------------------------------------------------------------
create or replace function private.donations_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.campaign_status;
  v_ends timestamptz;
  v_org uuid;
begin
  new.status := 'created';
  new.paid_at := null;
  select status, ends_at, organization_id into v_status, v_ends, v_org
  from public.campaigns where id = new.campaign_id;
  if v_status is distinct from 'published' then
    raise exception 'Esta campanha não está recebendo doações.' using errcode = 'P0001';
  end if;
  if v_ends is not null and v_ends < now() then
    raise exception 'Esta campanha já foi encerrada.' using errcode = 'P0001';
  end if;
  -- Pagamentos já iniciados continuam sendo confirmados (apply_payment_update não passa por aqui).
  if not private.org_is_approved(v_org) then
    raise exception 'O responsável por esta campanha está com a verificação pendente.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- 2. Repasses -----------------------------------------------------------------
create or replace function public.review_payout(
  p_payout_id uuid,
  p_decision public.payout_status,
  p_note text default null
)
returns public.payout_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.beneficiary_payouts%rowtype;
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) decide repasses.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;

  select * into v_payout from public.beneficiary_payouts where id = p_payout_id;
  if v_payout.id is null then
    raise exception 'Repasse não encontrado.' using errcode = 'P0002';
  end if;
  perform 1 from public.campaigns where id = v_payout.campaign_id for update;
  select * into v_payout from public.beneficiary_payouts where id = p_payout_id for update;

  if v_payout.status <> 'requested' then
    raise exception 'Somente repasses solicitados podem ser analisados.' using errcode = 'P0001';
  end if;
  if v_payout.requested_by = auth.uid() then
    raise exception 'Quem solicitou o repasse não pode aprová-lo.' using errcode = '42501';
  end if;
  if p_decision = 'rejected' and coalesce(trim(p_note), '') = '' then
    raise exception 'Informe o motivo da reprovação.' using errcode = 'P0001';
  end if;
  -- O cadastro pode ter perdido a aprovação DEPOIS do pedido (ex.: troca da chave PIX).
  if p_decision = 'approved' and not private.org_is_approved(v_payout.organization_id) then
    raise exception 'A organização não está aprovada; confira o cadastro antes de aprovar o repasse.' using errcode = 'P0001';
  end if;
  if p_decision = 'approved'
     and v_payout.amount_cents > private.campaign_available_for_payout(v_payout.campaign_id, v_payout.id) then
    raise exception 'Saldo contábil insuficiente para aprovar este repasse.' using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'payout', true);
  update public.beneficiary_payouts
  set status = p_decision, decided_by = auth.uid(), decided_at = now(), decision_note = p_note
  where id = p_payout_id;
  perform set_config('app.workflow', '', true);

  perform private.record_audit('payout.' || p_decision::text, 'beneficiary_payout', p_payout_id, '{}'::jsonb);
  return p_decision;
end;
$$;

-- Repasse aprovado cuja transferência não ocorreu. Sem isto, o valor ficava reservado para sempre.
create or replace function public.cancel_payout(p_payout_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) cancela repasses.' using errcode = '42501';
  end if;
  if char_length(coalesce(trim(p_reason), '')) < 10 then
    raise exception 'Justificativa obrigatória (mín. 10 caracteres).' using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'payout', true);
  update public.beneficiary_payouts
  set status = 'cancelled', decision_note = p_reason
  where id = p_payout_id and status = 'approved';
  if not found then
    raise exception 'Só repasses aprovados e ainda não pagos podem ser cancelados.' using errcode = 'P0001';
  end if;
  perform set_config('app.workflow', '', true);

  perform private.record_audit('payout.cancelled', 'beneficiary_payout', p_payout_id, '{}'::jsonb);
end;
$$;

revoke all on function public.cancel_payout(uuid, text) from public, anon, authenticated;
grant execute on function public.cancel_payout(uuid, text) to authenticated;

-- 3. Nome público -------------------------------------------------------------
create or replace function private.guard_organization_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.workflow', true), '') = 'organization' then
    return new;
  end if;

  if new.verification_status is distinct from old.verification_status
     or new.verified_at is distinct from old.verified_at
     or new.verification_expires_at is distinct from old.verification_expires_at then
    raise exception 'O status de verificação só pode ser alterado pelo fluxo de análise.'
      using errcode = '42501';
  end if;

  -- auth.uid() nulo = manutenção pelo servidor.
  if new.public_name is distinct from old.public_name and auth.uid() is not null then
    if old.verification_status in ('submitted', 'under_review') then
      raise exception 'O nome público não pode ser alterado durante a análise.' using errcode = '42501';
    end if;
    -- Nome público não é dado sigiloso: guardar os dois valores permite investigar fraude.
    perform private.record_audit('organization.public_name_changed', 'organization', new.id,
      jsonb_build_object('from', old.public_name, 'to', new.public_name, 'status', old.verification_status));
    if old.verification_status = 'approved' then
      new.verification_status := 'needs_revalidation';
      insert into public.organization_verifications
        (organization_id, from_status, to_status, decided_by, message_to_beneficiary)
      values (new.id, 'approved', 'needs_revalidation', auth.uid(),
        'Você alterou o nome público. Por segurança, envie o cadastro para uma nova análise.');
    end if;
  end if;
  return new;
end;
$$;

-- 4. Comprovantes -------------------------------------------------------------
create or replace function private.guard_expense_receipt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A rota pública de comprovantes assina o caminho gravado aqui com a chave do servidor.
  if new.receipt_path is not null
     and (tg_op = 'INSERT' or new.receipt_path is distinct from old.receipt_path
          or new.campaign_id is distinct from old.campaign_id)
     and new.receipt_path not like new.campaign_id::text || '/%' then
    raise exception 'O comprovante precisa pertencer a esta campanha.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_expense_receipt() from public;
create trigger expenses_receipt_guard before insert or update on public.expenses
  for each row execute function private.guard_expense_receipt();

-- 5. Configurações ------------------------------------------------------------
create or replace function private.audit_platform_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.value is distinct from old.value then
    perform private.record_audit('settings.changed', 'platform_setting', new.id,
      jsonb_build_object('key', new.key));
  end if;
  return new;
end;
$$;

revoke all on function private.audit_platform_settings() from public;
create trigger platform_settings_audit after update on public.platform_settings
  for each row execute function private.audit_platform_settings();

-- 6. Limite de tentativas -----------------------------------------------------
-- A chave já chega com o IP em hash (ver src/server/security/rate-limit.ts).
create table private.rate_limits (
  key text primary key check (char_length(key) <= 200),
  hits integer not null,
  resets_at timestamptz not null
);
create index rate_limits_resets_idx on private.rate_limits (resets_at);
alter table private.rate_limits enable row level security;
revoke all on private.rate_limits from public, anon, authenticated;

create or replace function public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  -- Limpeza ocasional, sem depender de tarefa agendada.
  if random() < 0.01 then
    delete from private.rate_limits where resets_at < now() - interval '1 day';
  end if;

  insert into private.rate_limits as r (key, hits, resets_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set hits = case when r.resets_at <= now() then 1 else r.hits + 1 end,
        resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
  returning hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- 7. Índices ------------------------------------------------------------------
create index if not exists refunds_transaction_idx on public.refunds (payment_transaction_id);
create index if not exists beneficiary_payouts_org_idx on public.beneficiary_payouts (organization_id);
create index if not exists complaints_campaign_idx on public.complaints (campaign_id);
create index if not exists organizations_created_by_idx on public.organizations (created_by);
create index if not exists expense_approvals_expense_idx on public.expense_approvals (expense_id);
create index if not exists reports_organization_idx on public.reports (organization_id);
create index if not exists recurring_donations_donor_idx on public.recurring_donations (donor_user_id);
create index if not exists privacy_requests_status_idx on public.privacy_requests (status, created_at);
