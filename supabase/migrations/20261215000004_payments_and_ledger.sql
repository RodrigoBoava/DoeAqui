-- =============================================================================
-- 0004 — Doações, pagamentos, webhooks, livro financeiro, recibos, estornos
-- =============================================================================
-- Princípios:
--   1. Só o servidor (service_role) cria doações e aplica mudanças de pagamento.
--   2. Pagamento só é "pago" quando o gateway confirma (webhook verificado ou
--      consulta direta). Nunca pelo redirecionamento do navegador.
--   3. Totais NÃO são campos editáveis: são somas do livro financeiro.
--   4. Lançamentos confirmados são imutáveis. Correção = lançamento de reversão
--      ou ajuste documentado.
--   5. Índices únicos parciais impedem dupla contabilização (webhook duplicado,
--      reprocessamento, corrida entre webhook e reconciliação).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Doações recorrentes (estrutura pronta; criação bloqueada por feature flag)
-- -----------------------------------------------------------------------------
create table public.recurring_donations (
  id uuid primary key default gen_random_uuid(),
  donor_user_id uuid not null references auth.users (id) on delete restrict,
  campaign_id uuid references public.campaigns (id) on delete restrict,
  amount_cents bigint not null check (amount_cents >= 500),
  method public.payment_method not null default 'credit_card',
  provider text not null check (provider in ('asaas', 'pagarme', 'sandbox')),
  external_subscription_id text,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  next_charge_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, external_subscription_id)
);

create trigger recurring_donations_updated_at before update on public.recurring_donations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Doações
-- -----------------------------------------------------------------------------
create table public.donations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete restrict,
  donor_user_id uuid references auth.users (id) on delete set null,
  -- Identificação perante a associação e o gateway (privada).
  donor_name text not null check (char_length(donor_name) between 2 and 160),
  donor_email text not null check (char_length(donor_email) <= 254),
  -- Exibição pública: nulo = "Anônimo". Anonimato público ≠ anonimato perante gateway/autoridades.
  public_display_name text check (char_length(public_display_name) <= 80),
  is_public_anonymous boolean not null default true,
  public_message text check (char_length(public_message) <= 280),
  amount_cents bigint not null check (amount_cents >= 100 and amount_cents <= 5000000),
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  method public.payment_method not null,
  status public.payment_status not null default 'created',
  recurring_donation_id uuid references public.recurring_donations (id) on delete set null,
  -- Gerada no navegador por tentativa; impede cobrança duplicada por duplo clique/reenvio.
  idempotency_key text not null unique check (char_length(idempotency_key) between 16 and 100),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint donations_anonymous_consistency
    check (not is_public_anonymous or public_display_name is null)
);

create index donations_campaign_idx on public.donations (campaign_id, status);
create index donations_donor_idx on public.donations (donor_user_id, created_at desc);

create trigger donations_updated_at before update on public.donations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Transações no gateway
-- -----------------------------------------------------------------------------
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations (id) on delete restrict,
  provider text not null check (provider in ('asaas', 'pagarme', 'sandbox')),
  environment text not null check (environment in ('sandbox', 'production')),
  external_id text,
  status public.payment_status not null default 'created',
  raw_status text,
  method public.payment_method not null,
  amount_cents bigint not null check (amount_cents > 0),
  fee_cents bigint not null default 0 check (fee_cents >= 0),
  net_cents bigint check (net_cents >= 0),
  refunded_cents bigint not null default 0 check (refunded_cents >= 0),
  pix_copy_paste text,
  pix_qr_code_base64 text,
  checkout_url text,
  expires_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_transactions_refund_le_amount check (refunded_cents <= amount_cents),
  unique (provider, external_id)
);

create index payment_transactions_donation_idx on public.payment_transactions (donation_id);
create index payment_transactions_status_idx on public.payment_transactions (status, updated_at);

create trigger payment_transactions_updated_at before update on public.payment_transactions
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Eventos de webhook (registro + idempotência)
-- -----------------------------------------------------------------------------
create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('asaas', 'pagarme', 'sandbox')),
  external_event_id text not null,
  event_type text not null,
  payment_external_id text,
  -- Payload com dados pessoais removidos (ver src/server/payments/redact.ts).
  payload_redacted jsonb not null,
  signature_valid boolean not null,
  processing_status public.webhook_processing_status not null default 'received',
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, external_event_id)
);

create index payment_webhook_events_pending_idx
  on public.payment_webhook_events (processing_status, received_at)
  where processing_status in ('received', 'failed');

-- -----------------------------------------------------------------------------
-- Estornos
-- -----------------------------------------------------------------------------
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations (id) on delete restrict,
  payment_transaction_id uuid not null references public.payment_transactions (id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null check (char_length(reason) between 3 and 1000),
  status text not null default 'requested' check (status in ('requested', 'processing', 'completed', 'failed')),
  external_id text,
  requested_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index refunds_donation_idx on public.refunds (donation_id);

-- -----------------------------------------------------------------------------
-- Livro financeiro
-- -----------------------------------------------------------------------------
create table public.financial_ledger (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete restrict,
  entry_type public.ledger_entry_type not null,
  -- Positivo = entrada na campanha; negativo = saída. Sinal validado por tipo.
  amount_cents bigint not null check (amount_cents <> 0),
  currency char(3) not null default 'BRL' check (currency = 'BRL'),
  status public.ledger_entry_status not null default 'confirmed',
  occurred_at timestamptz not null default now(),
  source text not null check (char_length(source) <= 200),
  destination text check (char_length(destination) <= 200),
  responsible_user_id uuid references auth.users (id),
  description text check (char_length(description) <= 1000),
  document_path text,
  external_reference text check (char_length(external_reference) <= 200),
  donation_id uuid references public.donations (id) on delete restrict,
  payment_transaction_id uuid references public.payment_transactions (id) on delete restrict,
  refund_id uuid references public.refunds (id) on delete restrict,
  expense_id uuid,
  payout_id uuid,
  reverses_entry_id uuid references public.financial_ledger (id) on delete restrict,
  created_at timestamptz not null default now(),

  constraint ledger_sign_by_type check (
    (entry_type = 'donation' and amount_cents > 0)
    or (entry_type in ('gateway_fee', 'refund', 'chargeback', 'expense', 'payout') and amount_cents < 0)
    or (entry_type in ('adjustment', 'reversal'))
  ),
  constraint ledger_links_by_type check (
    (entry_type <> 'donation' or donation_id is not null)
    and (entry_type <> 'gateway_fee' or payment_transaction_id is not null)
    and (entry_type <> 'refund' or refund_id is not null)
    and (entry_type <> 'chargeback' or donation_id is not null)
    and (entry_type <> 'expense' or expense_id is not null)
    and (entry_type <> 'payout' or payout_id is not null)
    and (entry_type <> 'reversal' or reverses_entry_id is not null)
  ),
  constraint ledger_adjustment_documented check (
    entry_type not in ('adjustment', 'reversal')
    or (responsible_user_id is not null and char_length(coalesce(description, '')) >= 10)
  )
);

create index ledger_campaign_idx on public.financial_ledger (campaign_id, occurred_at);
create index ledger_type_idx on public.financial_ledger (entry_type, status);

-- Anti-dupla contabilização
create unique index ledger_one_donation_entry on public.financial_ledger (donation_id)
  where entry_type = 'donation' and status <> 'cancelled';
create unique index ledger_one_fee_per_tx on public.financial_ledger (payment_transaction_id)
  where entry_type = 'gateway_fee' and status <> 'cancelled';
create unique index ledger_one_entry_per_refund on public.financial_ledger (refund_id)
  where entry_type = 'refund' and status <> 'cancelled';
create unique index ledger_one_chargeback_per_donation on public.financial_ledger (donation_id)
  where entry_type = 'chargeback' and status <> 'cancelled';
create unique index ledger_one_entry_per_expense on public.financial_ledger (expense_id)
  where entry_type = 'expense' and status <> 'cancelled';
create unique index ledger_one_entry_per_payout on public.financial_ledger (payout_id)
  where entry_type = 'payout' and status <> 'cancelled';
create unique index ledger_one_reversal_per_entry on public.financial_ledger (reverses_entry_id)
  where entry_type = 'reversal';

-- Imutabilidade
create or replace function private.guard_ledger_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'pending' then
    raise exception 'Lançamentos % não podem ser alterados. Use reversão ou ajuste documentado.', old.status
      using errcode = '42501';
  end if;
  -- Pendente só pode virar confirmado ou cancelado, sem mudar mais nada.
  if new.status not in ('confirmed', 'cancelled')
     or (to_jsonb(new) - 'status') <> (to_jsonb(old) - 'status') then
    raise exception 'Lançamento pendente só pode ser confirmado ou cancelado.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger ledger_guard_update before update on public.financial_ledger
  for each row execute function private.guard_ledger_update();

create trigger ledger_no_delete before delete on public.financial_ledger
  for each row execute function private.prevent_mutation();

create or replace function private.prevent_truncate()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'TRUNCATE bloqueado em %.', tg_table_name using errcode = '42501';
end;
$$;

create trigger ledger_no_truncate before truncate on public.financial_ledger
  for each statement execute function private.prevent_truncate();

-- Reversão precisa espelhar exatamente o lançamento original.
create or replace function private.validate_reversal()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_original public.financial_ledger%rowtype;
begin
  if new.entry_type = 'reversal' then
    select * into v_original from public.financial_ledger where id = new.reverses_entry_id;
    if v_original.id is null then
      raise exception 'Lançamento a reverter não encontrado.' using errcode = 'P0002';
    end if;
    if v_original.entry_type = 'reversal' then
      raise exception 'Não é possível reverter uma reversão; registre um ajuste.' using errcode = 'P0001';
    end if;
    if v_original.status <> 'confirmed' then
      raise exception 'Só lançamentos confirmados podem ser revertidos.' using errcode = 'P0001';
    end if;
    if new.amount_cents <> -v_original.amount_cents or new.campaign_id <> v_original.campaign_id then
      raise exception 'A reversão deve ter valor oposto e mesma campanha do original.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger ledger_validate_reversal before insert on public.financial_ledger
  for each row execute function private.validate_reversal();

-- -----------------------------------------------------------------------------
-- Recibos
-- -----------------------------------------------------------------------------
create sequence public.receipt_number_seq;

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null unique references public.donations (id) on delete restrict,
  receipt_number text not null unique,
  verification_code text not null unique,
  amount_cents bigint not null check (amount_cents > 0),
  issued_at timestamptz not null default now(),
  -- Cópia da identificação institucional no momento da emissão (configurável).
  institution_snapshot jsonb not null default '{}'::jsonb,
  -- Recibo de doação ≠ comprovante fiscal dedutível (ver PENDENCIAS.md).
  is_tax_deductible boolean not null default false
);

create trigger receipts_immutable before update or delete on public.receipts
  for each row execute function private.prevent_mutation();

-- -----------------------------------------------------------------------------
-- Guardas de status (somente pelo fluxo de pagamento)
-- -----------------------------------------------------------------------------
create or replace function private.guard_payment_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'donations' then
    if (new.status is distinct from old.status
        or new.paid_at is distinct from old.paid_at
        or new.amount_cents is distinct from old.amount_cents
        or new.campaign_id is distinct from old.campaign_id)
       and coalesce(current_setting('app.workflow', true), '') <> 'payment' then
      raise exception 'Status/valor da doação só muda pelo fluxo de pagamento.' using errcode = '42501';
    end if;
  else
    if (new.status is distinct from old.status
        or new.amount_cents is distinct from old.amount_cents
        or new.fee_cents is distinct from old.fee_cents
        or new.refunded_cents is distinct from old.refunded_cents
        or new.donation_id is distinct from old.donation_id)
       and coalesce(current_setting('app.workflow', true), '') <> 'payment' then
      raise exception 'Status/valores da transação só mudam pelo fluxo de pagamento.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger donations_status_guard before update on public.donations
  for each row execute function private.guard_payment_status();
create trigger payment_transactions_status_guard before update on public.payment_transactions
  for each row execute function private.guard_payment_status();

create trigger donations_no_delete before delete on public.donations
  for each row execute function private.prevent_mutation();
create trigger payment_transactions_no_delete before delete on public.payment_transactions
  for each row execute function private.prevent_mutation();

-- Doação nova: status inicial forçado e campanha aceitando doações.
create or replace function private.donations_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_status public.campaign_status;
  v_ends timestamptz;
begin
  new.status := 'created';
  new.paid_at := null;
  select status, ends_at into v_status, v_ends from public.campaigns where id = new.campaign_id;
  if v_status is distinct from 'published' then
    raise exception 'Esta campanha não está recebendo doações.' using errcode = 'P0001';
  end if;
  if v_ends is not null and v_ends < now() then
    raise exception 'Esta campanha já foi encerrada.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger donations_before_insert before insert on public.donations
  for each row execute function private.donations_before_insert();

-- -----------------------------------------------------------------------------
-- Máquina de estados de pagamento
-- -----------------------------------------------------------------------------
create or replace function public.payment_transition_allowed(
  p_from public.payment_status,
  p_to public.payment_status
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_from = p_to then false
    when p_from in ('created', 'pending')
      then p_to in ('pending', 'paid', 'failed', 'cancelled', 'expired')
    when p_from = 'paid'
      then p_to in ('refunded', 'partially_refunded', 'charged_back')
    when p_from = 'partially_refunded'
      then p_to in ('refunded', 'charged_back')
    else false -- failed, cancelled, expired, refunded, charged_back são terminais
  end;
$$;

create or replace function private.issue_receipt(p_donation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_amount bigint;
  v_snapshot jsonb;
begin
  select id into v_id from public.receipts where donation_id = p_donation_id;
  if v_id is not null then
    return v_id;
  end if;

  select amount_cents into v_amount from public.donations where id = p_donation_id;
  select coalesce(value, '{}'::jsonb) into v_snapshot
  from public.platform_settings where key = 'institution.receipt_identity';

  insert into public.receipts (donation_id, receipt_number, verification_code, amount_cents, institution_snapshot)
  values (
    p_donation_id,
    'REC-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-'
      || lpad(nextval('public.receipt_number_seq')::text, 8, '0'),
    upper(encode(extensions.gen_random_bytes(6), 'hex')),
    v_amount,
    coalesce(v_snapshot, '{}'::jsonb)
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Aplica uma atualização de pagamento confirmada pelo gateway.
-- Idempotente: pode ser chamada N vezes com o mesmo estado sem efeito colateral.
-- p_refunded_total_cents = total estornado acumulado informado pelo gateway.
create or replace function public.apply_payment_update(
  p_transaction_id uuid,
  p_status public.payment_status,
  p_fee_cents bigint default null,
  p_net_cents bigint default null,
  p_raw_status text default null,
  p_refunded_total_cents bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.payment_transactions%rowtype;
  v_donation public.donations%rowtype;
  v_from public.payment_status;
  v_refunded_ledgered bigint;
  v_delta bigint;
  v_refund_id uuid;
  v_chargeback_amount bigint;
begin
  select * into v_tx from public.payment_transactions where id = p_transaction_id for update;
  if v_tx.id is null then
    raise exception 'Transação não encontrada.' using errcode = 'P0002';
  end if;
  select * into v_donation from public.donations where id = v_tx.donation_id for update;
  v_from := v_tx.status;

  -- Mesmo status: no-op (exceto novos estornos parciais).
  if v_from = p_status and p_status <> 'partially_refunded' then
    update public.payment_transactions set last_synced_at = now() where id = v_tx.id;
    return jsonb_build_object('applied', false, 'reason', 'same_status', 'status', v_from);
  end if;

  if v_from <> p_status and not public.payment_transition_allowed(v_from, p_status) then
    perform private.record_audit('payment.transition_rejected', 'payment_transaction', v_tx.id,
      jsonb_build_object('from', v_from, 'to', p_status));
    return jsonb_build_object('applied', false, 'reason', 'transition_not_allowed',
                              'from', v_from, 'to', p_status);
  end if;

  if p_fee_cents is not null and (p_fee_cents < 0 or p_fee_cents > v_tx.amount_cents) then
    raise exception 'Taxa inválida.' using errcode = 'P0001';
  end if;
  if p_refunded_total_cents is not null
     and (p_refunded_total_cents < 0 or p_refunded_total_cents > v_tx.amount_cents) then
    raise exception 'Valor estornado inválido.' using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'payment', true);

  update public.payment_transactions
  set status = p_status,
      raw_status = coalesce(p_raw_status, raw_status),
      fee_cents = coalesce(p_fee_cents, fee_cents),
      net_cents = coalesce(p_net_cents, net_cents),
      refunded_cents = case
        when p_status = 'refunded' then amount_cents
        when p_refunded_total_cents is not null then greatest(refunded_cents, p_refunded_total_cents)
        else refunded_cents end,
      last_synced_at = now()
  where id = v_tx.id
  returning * into v_tx;

  update public.donations
  set status = p_status,
      paid_at = case when p_status = 'paid' then now() else paid_at end
  where id = v_donation.id;

  -- ---- Lançamentos ----------------------------------------------------------
  if p_status = 'paid' then
    insert into public.financial_ledger
      (campaign_id, entry_type, amount_cents, source, destination, donation_id,
       payment_transaction_id, external_reference, description)
    values
      (v_donation.campaign_id, 'donation', v_donation.amount_cents,
       'gateway:' || v_tx.provider, 'conta_institucional', v_donation.id,
       v_tx.id, v_tx.external_id, 'Doação confirmada pelo gateway')
    on conflict (donation_id) where entry_type = 'donation' and status <> 'cancelled' do nothing;

    if coalesce(v_tx.fee_cents, 0) > 0 then
      insert into public.financial_ledger
        (campaign_id, entry_type, amount_cents, source, destination,
         payment_transaction_id, external_reference, description)
      values
        (v_donation.campaign_id, 'gateway_fee', -v_tx.fee_cents,
         'conta_institucional', 'gateway:' || v_tx.provider,
         v_tx.id, v_tx.external_id, 'Taxa do meio de pagamento')
      on conflict (payment_transaction_id) where entry_type = 'gateway_fee' and status <> 'cancelled' do nothing;
    end if;

    perform private.issue_receipt(v_donation.id);
  end if;

  if p_status in ('refunded', 'partially_refunded') then
    select coalesce(-sum(l.amount_cents), 0) into v_refunded_ledgered
    from public.financial_ledger l
    join public.refunds r on r.id = l.refund_id
    where l.entry_type = 'refund' and l.status = 'confirmed' and r.donation_id = v_donation.id;

    v_delta := v_tx.refunded_cents - v_refunded_ledgered;

    if v_delta > 0 then
      select id into v_refund_id from public.refunds
      where payment_transaction_id = v_tx.id and status in ('requested', 'processing')
        and amount_cents = v_delta
      order by created_at
      limit 1
      for update;

      if v_refund_id is null then
        insert into public.refunds (donation_id, payment_transaction_id, amount_cents, reason, status, completed_at)
        values (v_donation.id, v_tx.id, v_delta, 'Estorno informado pelo gateway', 'completed', now())
        returning id into v_refund_id;
      else
        update public.refunds set status = 'completed', completed_at = now() where id = v_refund_id;
      end if;

      insert into public.financial_ledger
        (campaign_id, entry_type, amount_cents, source, destination, donation_id,
         payment_transaction_id, refund_id, external_reference, description)
      values
        (v_donation.campaign_id, 'refund', -v_delta, 'conta_institucional', 'doador',
         v_donation.id, v_tx.id, v_refund_id, v_tx.external_id, 'Estorno ao doador');
    end if;
  end if;

  if p_status = 'charged_back' then
    v_chargeback_amount := v_tx.amount_cents - v_tx.refunded_cents;
    if v_chargeback_amount > 0 then
      insert into public.financial_ledger
        (campaign_id, entry_type, amount_cents, source, destination, donation_id,
         payment_transaction_id, external_reference, description)
      values
        (v_donation.campaign_id, 'chargeback', -v_chargeback_amount, 'conta_institucional',
         'gateway:' || v_tx.provider, v_donation.id, v_tx.id, v_tx.external_id,
         'Chargeback (contestação do portador do cartão)')
      on conflict (donation_id) where entry_type = 'chargeback' and status <> 'cancelled' do nothing;
    end if;
  end if;

  perform set_config('app.workflow', '', true);

  perform private.record_audit('payment.status_applied', 'payment_transaction', v_tx.id,
    jsonb_build_object('from', v_from, 'to', p_status));

  return jsonb_build_object('applied', true, 'from', v_from, 'to', p_status);
end;
$$;

-- Equipe financeira solicita estorno (a efetivação vem do gateway via apply_payment_update).
create or replace function public.request_refund(
  p_donation_id uuid,
  p_amount_cents bigint,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.payment_transactions%rowtype;
  v_open bigint;
  v_id uuid;
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) pode solicitar estornos.' using errcode = '42501';
  end if;

  select * into v_tx from public.payment_transactions
  where donation_id = p_donation_id and status in ('paid', 'partially_refunded')
  order by created_at desc limit 1 for update;

  if v_tx.id is null then
    raise exception 'Não há pagamento confirmado para estornar.' using errcode = 'P0001';
  end if;

  select coalesce(sum(amount_cents), 0) into v_open from public.refunds
  where payment_transaction_id = v_tx.id and status in ('requested', 'processing');

  if p_amount_cents <= 0 or p_amount_cents > v_tx.amount_cents - v_tx.refunded_cents - v_open then
    raise exception 'Valor de estorno acima do disponível.' using errcode = 'P0001';
  end if;

  insert into public.refunds (donation_id, payment_transaction_id, amount_cents, reason, status, requested_by)
  values (p_donation_id, v_tx.id, p_amount_cents, p_reason, 'requested', auth.uid())
  returning id into v_id;

  perform private.record_audit('refund.requested', 'refund', v_id,
    jsonb_build_object('amount_cents', p_amount_cents));
  return v_id;
end;
$$;

-- Reversão documentada de um lançamento confirmado.
create or replace function public.reverse_ledger_entry(p_entry_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.financial_ledger%rowtype;
  v_id uuid;
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) pode reverter lançamentos.' using errcode = '42501';
  end if;
  if char_length(coalesce(trim(p_reason), '')) < 10 then
    raise exception 'Justificativa obrigatória (mín. 10 caracteres).' using errcode = 'P0001';
  end if;

  select * into v_entry from public.financial_ledger where id = p_entry_id;
  if v_entry.id is null then
    raise exception 'Lançamento não encontrado.' using errcode = 'P0002';
  end if;

  insert into public.financial_ledger
    (campaign_id, entry_type, amount_cents, source, destination, responsible_user_id,
     description, reverses_entry_id, external_reference)
  values
    (v_entry.campaign_id, 'reversal', -v_entry.amount_cents, 'ajuste_interno',
     v_entry.source, auth.uid(), p_reason, v_entry.id, v_entry.external_reference)
  returning id into v_id;

  perform private.record_audit('ledger.reversed', 'financial_ledger', p_entry_id,
    jsonb_build_object('reversal_id', v_id));
  return v_id;
end;
$$;

create or replace function public.create_ledger_adjustment(
  p_campaign_id uuid,
  p_amount_cents bigint,
  p_reason text,
  p_document_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) pode registrar ajustes.' using errcode = '42501';
  end if;

  insert into public.financial_ledger
    (campaign_id, entry_type, amount_cents, source, responsible_user_id, description, document_path)
  values
    (p_campaign_id, 'adjustment', p_amount_cents, 'ajuste_interno', auth.uid(), p_reason, p_document_path)
  returning id into v_id;

  perform private.record_audit('ledger.adjustment', 'financial_ledger', v_id,
    jsonb_build_object('amount_cents', p_amount_cents));
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.recurring_donations enable row level security;
alter table public.donations enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.refunds enable row level security;
alter table public.financial_ledger enable row level security;
alter table public.receipts enable row level security;

-- Nenhuma política de INSERT/UPDATE/DELETE para clientes: escrita só pelo servidor.
create policy "donations: doador vê as próprias; financeiro vê todas" on public.donations
  for select to authenticated using (donor_user_id = auth.uid() or private.is_finance() or private.is_admin());

create policy "tx: doador vê as próprias; financeiro vê todas" on public.payment_transactions
  for select to authenticated
  using (
    private.is_finance() or private.is_admin()
    or exists (select 1 from public.donations d where d.id = donation_id and d.donor_user_id = auth.uid())
  );

create policy "webhooks: financeiro lê" on public.payment_webhook_events
  for select to authenticated using (private.is_finance() or private.is_admin());

create policy "refunds: doador vê os próprios; financeiro vê todos" on public.refunds
  for select to authenticated
  using (
    private.is_finance()
    or exists (select 1 from public.donations d where d.id = donation_id and d.donor_user_id = auth.uid())
  );

create policy "ledger: financeiro e membros da organização leem" on public.financial_ledger
  for select to authenticated
  using (
    private.is_finance() or private.is_admin()
    or private.is_org_member(private.campaign_org(campaign_id))
  );

create policy "receipts: doador vê os próprios" on public.receipts
  for select to authenticated
  using (
    private.is_finance()
    or exists (select 1 from public.donations d where d.id = donation_id and d.donor_user_id = auth.uid())
  );

create policy "recurring: doador vê as próprias" on public.recurring_donations
  for select to authenticated using (donor_user_id = auth.uid() or private.is_finance());

-- Cancelamento de recorrência pelo próprio doador.
create or replace function public.cancel_my_recurring_donation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.recurring_donations
  set status = 'cancelled', cancelled_at = now()
  where id = p_id and donor_user_id = auth.uid() and status <> 'cancelled';
  if not found then
    raise exception 'Recorrência não encontrada.' using errcode = 'P0002';
  end if;
  perform private.record_audit('recurring.cancelled', 'recurring_donation', p_id, '{}'::jsonb);
end;
$$;
