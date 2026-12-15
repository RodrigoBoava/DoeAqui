-- =============================================================================
-- 0005 — Despesas, repasses, prestação de contas, denúncias, conciliação,
--        transparência pública
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Saldo contábil da campanha (NÃO é saldo bancário; ver docs/FINANCEIRO.md)
-- -----------------------------------------------------------------------------
create or replace function private.campaign_ledger_balance(p_campaign_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount_cents), 0)::bigint
  from public.financial_ledger
  where campaign_id = p_campaign_id and status = 'confirmed';
$$;

-- -----------------------------------------------------------------------------
-- Despesas
-- -----------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete restrict,
  description text not null check (char_length(description) between 3 and 500),
  category public.expense_category not null,
  amount_cents bigint not null check (amount_cents > 0),
  expense_date date not null,
  supplier_name text not null check (char_length(supplier_name) between 2 and 200),
  -- Bucket privado "expense-receipts": {campaign_id}/{uuid}.{ext}
  receipt_path text,
  -- Somente comprovantes sem dados pessoais podem ser marcados como públicos.
  receipt_is_public boolean not null default false,
  status public.expense_status not null default 'draft',
  submitted_by uuid not null references auth.users (id),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expenses_campaign_idx on public.expenses (campaign_id, status);

create trigger expenses_updated_at before update on public.expenses
  for each row execute function private.set_updated_at();

alter table public.financial_ledger
  add constraint financial_ledger_expense_fk foreign key (expense_id) references public.expenses (id) on delete restrict;

create table public.expense_approvals (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected')),
  decided_by uuid not null references auth.users (id),
  note text check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create trigger expense_approvals_immutable before update or delete on public.expense_approvals
  for each row execute function private.prevent_mutation();

create or replace function private.guard_expense_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'submitted') then
      raise exception 'Despesas começam como rascunho ou enviadas.' using errcode = '42501';
    end if;
    if auth.uid() is not null then
      new.submitted_by := auth.uid();
    end if;
    return new;
  end if;
  -- Após aprovada, a despesa é imutável (correção via reversão no livro).
  if old.status in ('approved', 'rejected', 'cancelled')
     and coalesce(current_setting('app.workflow', true), '') <> 'expense' then
    raise exception 'Despesa % não pode ser alterada.', old.status using errcode = '42501';
  end if;
  if new.status in ('approved', 'rejected')
     and coalesce(current_setting('app.workflow', true), '') <> 'expense' then
    raise exception 'Aprovação de despesa só pelo fluxo financeiro.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger expenses_guard before insert or update on public.expenses
  for each row execute function private.guard_expense_status();

create trigger expenses_no_delete before delete on public.expenses
  for each row execute function private.prevent_mutation();

create or replace function public.review_expense(
  p_expense_id uuid,
  p_decision text,
  p_note text default null
)
returns public.expense_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expense public.expenses%rowtype;
  v_available bigint;
  v_reserved bigint;
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) aprova despesas.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;

  select * into v_expense from public.expenses where id = p_expense_id for update;
  if v_expense.id is null then
    raise exception 'Despesa não encontrada.' using errcode = 'P0002';
  end if;
  if v_expense.status <> 'submitted' then
    raise exception 'Somente despesas enviadas podem ser analisadas.' using errcode = 'P0001';
  end if;
  if v_expense.submitted_by = auth.uid() then
    raise exception 'Quem registrou a despesa não pode aprová-la.' using errcode = '42501';
  end if;
  if p_decision = 'approved' and v_expense.receipt_path is null then
    raise exception 'Despesa sem comprovante não pode ser aprovada.' using errcode = 'P0001';
  end if;
  if p_decision = 'rejected' and coalesce(trim(p_note), '') = '' then
    raise exception 'Informe o motivo da reprovação.' using errcode = 'P0001';
  end if;

  if p_decision = 'approved' then
    -- Lock na campanha serializa aprovações concorrentes de despesas/repasses.
    perform 1 from public.campaigns where id = v_expense.campaign_id for update;
    v_available := private.campaign_ledger_balance(v_expense.campaign_id);
    select coalesce(sum(amount_cents), 0) into v_reserved from public.beneficiary_payouts
    where campaign_id = v_expense.campaign_id and status in ('requested', 'approved');
    if v_expense.amount_cents > v_available - v_reserved then
      raise exception 'Saldo contábil insuficiente na campanha para esta despesa.' using errcode = 'P0001';
    end if;
  end if;

  perform set_config('app.workflow', 'expense', true);
  update public.expenses set status = p_decision::public.expense_status where id = p_expense_id;
  perform set_config('app.workflow', '', true);

  insert into public.expense_approvals (expense_id, decision, decided_by, note)
  values (p_expense_id, p_decision, auth.uid(), p_note);

  if p_decision = 'approved' then
    insert into public.financial_ledger
      (campaign_id, entry_type, amount_cents, source, destination, responsible_user_id,
       expense_id, document_path, description, occurred_at)
    values
      (v_expense.campaign_id, 'expense', -v_expense.amount_cents, 'conta_institucional',
       v_expense.supplier_name, auth.uid(), v_expense.id, v_expense.receipt_path,
       v_expense.description, v_expense.expense_date::timestamptz);
  end if;

  perform private.record_audit('expense.' || p_decision, 'expense', p_expense_id,
    jsonb_build_object('amount_cents', v_expense.amount_cents));
  return p_decision::public.expense_status;
end;
$$;

-- -----------------------------------------------------------------------------
-- Repasses ao beneficiário
-- -----------------------------------------------------------------------------
-- Este módulo REGISTRA repasses. Transferências automáticas ficam desabilitadas
-- até aprovação jurídica e do gateway (ver PENDENCIAS.md, flag payouts.automatic_enabled).
create table public.beneficiary_payouts (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete restrict,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  status public.payout_status not null default 'requested',
  purpose text not null check (char_length(purpose) between 10 and 2000),
  requested_by uuid not null references auth.users (id),
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 2000),
  paid_by uuid references auth.users (id),
  paid_at timestamptz,
  external_reference text check (char_length(external_reference) <= 200),
  proof_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index beneficiary_payouts_campaign_idx on public.beneficiary_payouts (campaign_id, status);

create trigger beneficiary_payouts_updated_at before update on public.beneficiary_payouts
  for each row execute function private.set_updated_at();

alter table public.financial_ledger
  add constraint financial_ledger_payout_fk foreign key (payout_id) references public.beneficiary_payouts (id) on delete restrict;

create or replace function private.guard_payout()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.workflow', true), '') <> 'payout' then
    raise exception 'Repasses só mudam pelo fluxo financeiro.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger beneficiary_payouts_guard before insert or update on public.beneficiary_payouts
  for each row execute function private.guard_payout();
create trigger beneficiary_payouts_no_delete before delete on public.beneficiary_payouts
  for each row execute function private.prevent_mutation();

create or replace function private.campaign_available_for_payout(p_campaign_id uuid, p_exclude uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select private.campaign_ledger_balance(p_campaign_id) - coalesce((
    select sum(amount_cents) from public.beneficiary_payouts
    where campaign_id = p_campaign_id and status in ('requested', 'approved')
      and id is distinct from p_exclude
  ), 0);
$$;

create or replace function public.request_payout(
  p_campaign_id uuid,
  p_amount_cents bigint,
  p_purpose text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_id uuid;
begin
  select organization_id into v_org from public.campaigns where id = p_campaign_id for update;
  if v_org is null then
    raise exception 'Campanha não encontrada.' using errcode = 'P0002';
  end if;
  if not private.can_manage_org(v_org) then
    raise exception 'Sem permissão para solicitar repasse.' using errcode = '42501';
  end if;
  if not private.org_is_approved(v_org) then
    raise exception 'Organização não está aprovada.' using errcode = 'P0001';
  end if;
  if p_amount_cents <= 0 or p_amount_cents > private.campaign_available_for_payout(p_campaign_id, null) then
    raise exception 'Valor acima do saldo disponível para repasse.' using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'payout', true);
  insert into public.beneficiary_payouts (campaign_id, organization_id, amount_cents, purpose, requested_by)
  values (p_campaign_id, v_org, p_amount_cents, p_purpose, auth.uid())
  returning id into v_id;
  perform set_config('app.workflow', '', true);

  perform private.record_audit('payout.requested', 'beneficiary_payout', v_id,
    jsonb_build_object('amount_cents', p_amount_cents));
  return v_id;
end;
$$;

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

-- Registra que a transferência (feita fora do sistema, pela conta institucional) ocorreu.
create or replace function public.mark_payout_paid(
  p_payout_id uuid,
  p_external_reference text,
  p_proof_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.beneficiary_payouts%rowtype;
begin
  if auth.uid() is null or not private.is_finance() then
    raise exception 'Apenas a equipe financeira (com MFA) registra pagamentos de repasse.' using errcode = '42501';
  end if;
  select * into v_payout from public.beneficiary_payouts where id = p_payout_id for update;
  if v_payout.id is null then
    raise exception 'Repasse não encontrado.' using errcode = 'P0002';
  end if;
  if v_payout.status <> 'approved' or v_payout.decided_by is null then
    raise exception 'Repasse precisa estar aprovado antes do pagamento.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_external_reference), '') = '' or coalesce(trim(p_proof_path), '') = '' then
    raise exception 'Informe a referência da transferência e o comprovante.' using errcode = 'P0001';
  end if;

  perform set_config('app.workflow', 'payout', true);
  update public.beneficiary_payouts
  set status = 'paid', paid_by = auth.uid(), paid_at = now(),
      external_reference = p_external_reference, proof_path = p_proof_path
  where id = p_payout_id;
  perform set_config('app.workflow', '', true);

  insert into public.financial_ledger
    (campaign_id, entry_type, amount_cents, source, destination, responsible_user_id,
     payout_id, document_path, external_reference, description)
  values
    (v_payout.campaign_id, 'payout', -v_payout.amount_cents, 'conta_institucional',
     'organizacao:' || v_payout.organization_id::text, auth.uid(), v_payout.id,
     p_proof_path, p_external_reference, 'Repasse ao beneficiário: ' || v_payout.purpose);

  perform private.record_audit('payout.paid', 'beneficiary_payout', p_payout_id, '{}'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- Prestação de contas
-- -----------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  campaign_id uuid references public.campaigns (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 200),
  summary text check (char_length(summary) <= 10000),
  period_start date,
  period_end date,
  file_path text,
  is_public boolean not null default false,
  published_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  constraint reports_period check (period_end is null or period_start is null or period_end >= period_start)
);

create index reports_campaign_idx on public.reports (campaign_id) where is_public;

-- -----------------------------------------------------------------------------
-- Denúncias
-- -----------------------------------------------------------------------------
create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  reporter_user_id uuid references auth.users (id) on delete set null,
  reporter_email text check (char_length(reporter_email) <= 254),
  reason text not null check (reason in (
    'fraude', 'informacao_falsa', 'imagem_nao_autorizada', 'maus_tratos',
    'uso_indevido_recursos', 'dados_pessoais_expostos', 'outro'
  )),
  description text not null check (char_length(description) between 10 and 5000),
  status public.complaint_status not null default 'open',
  handled_by uuid references auth.users (id),
  resolution_note text check (char_length(resolution_note) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index complaints_status_idx on public.complaints (status, created_at);

create trigger complaints_updated_at before update on public.complaints
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Conciliação bancária
-- -----------------------------------------------------------------------------
create table public.bank_statement_entries (
  id uuid primary key default gen_random_uuid(),
  account_label text not null check (char_length(account_label) <= 80),
  occurred_on date not null,
  description text not null check (char_length(description) <= 500),
  amount_cents bigint not null check (amount_cents <> 0),
  -- Identificador da linha no extrato (OFX FITID ou hash), impede importação duplicada.
  external_id text not null,
  matched_transaction_id uuid references public.payment_transactions (id),
  matched_payout_id uuid references public.beneficiary_payouts (id),
  match_note text,
  imported_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  unique (account_label, external_id)
);

-- Divergências entre gateway e livro (consultada pelo painel de conciliação).
create or replace view public.reconciliation_issues
with (security_invoker = true)
as
  select t.id as payment_transaction_id, t.donation_id, 'paid_without_ledger'::text as issue,
         t.amount_cents as expected_cents, 0::bigint as ledger_cents
  from public.payment_transactions t
  where t.status in ('paid', 'partially_refunded', 'refunded', 'charged_back')
    and not exists (
      select 1 from public.financial_ledger l
      where l.donation_id = t.donation_id and l.entry_type = 'donation' and l.status = 'confirmed'
    )
  union all
  select t.id, t.donation_id, 'fee_mismatch',
         -t.fee_cents,
         coalesce((select sum(l.amount_cents) from public.financial_ledger l
                   where l.payment_transaction_id = t.id and l.entry_type = 'gateway_fee'
                     and l.status = 'confirmed'), 0)
  from public.payment_transactions t
  where t.status = 'paid'
    and -t.fee_cents <> coalesce((select sum(l.amount_cents) from public.financial_ledger l
                   where l.payment_transaction_id = t.id and l.entry_type = 'gateway_fee'
                     and l.status = 'confirmed'), 0)
  union all
  select t.id, t.donation_id, 'refund_mismatch',
         -t.refunded_cents,
         coalesce((select sum(l.amount_cents) from public.financial_ledger l
                   where l.payment_transaction_id = t.id and l.entry_type = 'refund'
                     and l.status = 'confirmed'), 0)
  from public.payment_transactions t
  where t.refunded_cents > 0
    and -t.refunded_cents <> coalesce((select sum(l.amount_cents) from public.financial_ledger l
                   where l.payment_transaction_id = t.id and l.entry_type = 'refund'
                     and l.status = 'confirmed'), 0)
  union all
  select t.id, t.donation_id, 'stale_pending',
         t.amount_cents, 0
  from public.payment_transactions t
  where t.status in ('created', 'pending') and t.created_at < now() - interval '2 days';

-- -----------------------------------------------------------------------------
-- Transparência pública (somente campanhas públicas, sem dados pessoais)
-- -----------------------------------------------------------------------------
-- Funções SECURITY DEFINER: agregam o livro (privado) e expõem só totais.
create or replace function public.get_campaign_public_stats(p_campaign_ids uuid[])
returns table (
  campaign_id uuid,
  raised_cents bigint,          -- doações confirmadas
  refunded_cents bigint,        -- estornos + chargebacks (positivo)
  net_raised_cents bigint,      -- arrecadado líquido de estornos
  fees_cents bigint,
  expenses_cents bigint,
  payouts_cents bigint,
  adjustments_cents bigint,
  balance_cents bigint,         -- saldo contábil da campanha
  donation_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    coalesce(sum(l.amount_cents) filter (where l.entry_type = 'donation'), 0)::bigint,
    coalesce(-sum(l.amount_cents) filter (where l.entry_type in ('refund', 'chargeback')), 0)::bigint,
    coalesce(sum(l.amount_cents) filter (where l.entry_type in ('donation', 'refund', 'chargeback')), 0)::bigint,
    coalesce(-sum(l.amount_cents) filter (where l.entry_type = 'gateway_fee'), 0)::bigint,
    coalesce(-sum(l.amount_cents) filter (where l.entry_type = 'expense'), 0)::bigint,
    coalesce(-sum(l.amount_cents) filter (where l.entry_type = 'payout'), 0)::bigint,
    coalesce(sum(l.amount_cents) filter (where l.entry_type in ('adjustment', 'reversal')), 0)::bigint,
    coalesce(sum(l.amount_cents), 0)::bigint,
    (select count(*) from public.donations d
      where d.campaign_id = c.id and d.status in ('paid', 'partially_refunded'))::bigint
  from public.campaigns c
  left join public.financial_ledger l on l.campaign_id = c.id and l.status = 'confirmed'
  where c.id = any (p_campaign_ids)
    and c.status in ('published', 'paused', 'completed')
    and c.deleted_at is null
  group by c.id;
$$;

create or replace function public.get_campaign_public_donors(p_campaign_id uuid, p_limit integer default 20)
returns table (display_name text, message text, paid_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when d.is_public_anonymous then null else d.public_display_name end,
    d.public_message,
    d.paid_at
  from public.donations d
  where d.campaign_id = p_campaign_id
    and d.status = 'paid'
    and private.campaign_is_public(p_campaign_id)
  order by d.paid_at desc
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.get_platform_impact()
returns table (
  net_raised_cents bigint,
  paid_donations bigint,
  published_campaigns bigint,
  completed_campaigns bigint,
  approved_organizations bigint,
  expenses_documented_cents bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select sum(l.amount_cents) from public.financial_ledger l
              join public.campaigns c on c.id = l.campaign_id
              where l.status = 'confirmed' and l.entry_type in ('donation', 'refund', 'chargeback')
                and c.status in ('published', 'paused', 'completed')), 0)::bigint,
    (select count(*) from public.donations d
      join public.campaigns c on c.id = d.campaign_id
      where d.status in ('paid', 'partially_refunded')
        and c.status in ('published', 'paused', 'completed'))::bigint,
    (select count(*) from public.campaigns where status = 'published' and deleted_at is null)::bigint,
    (select count(*) from public.campaigns where status = 'completed' and deleted_at is null)::bigint,
    (select count(*) from public.organizations where verification_status = 'approved' and deleted_at is null)::bigint,
    coalesce((select -sum(l.amount_cents) from public.financial_ledger l
              join public.campaigns c on c.id = l.campaign_id
              where l.status = 'confirmed' and l.entry_type = 'expense'
                and c.status in ('published', 'paused', 'completed')), 0)::bigint;
$$;

create or replace function public.get_admin_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'confirmed_donations_cents', coalesce((select sum(amount_cents) from public.financial_ledger
        where entry_type = 'donation' and status = 'confirmed'), 0),
    'active_campaigns', (select count(*) from public.campaigns where status = 'published'),
    'campaigns_awaiting_review', (select count(*) from public.campaigns where status in ('submitted', 'under_review')),
    'organizations_awaiting_review', (select count(*) from public.organizations
        where verification_status in ('submitted', 'under_review')),
    'expenses_pending', (select count(*) from public.expenses where status = 'submitted'),
    'payouts_pending', (select count(*) from public.beneficiary_payouts where status in ('requested', 'approved')),
    'refunds_cents', coalesce((select -sum(amount_cents) from public.financial_ledger
        where entry_type = 'refund' and status = 'confirmed'), 0),
    'chargebacks_cents', coalesce((select -sum(amount_cents) from public.financial_ledger
        where entry_type = 'chargeback' and status = 'confirmed'), 0),
    'reconciliation_issues', (select count(*) from public.reconciliation_issues),
    'open_complaints', (select count(*) from public.complaints where status in ('open', 'investigating'))
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.expenses enable row level security;
alter table public.expense_approvals enable row level security;
alter table public.beneficiary_payouts enable row level security;
alter table public.reports enable row level security;
alter table public.complaints enable row level security;
alter table public.bank_statement_entries enable row level security;

create policy "expenses: públicas quando aprovadas" on public.expenses
  for select to anon, authenticated
  using (
    (status = 'approved' and private.campaign_is_public(campaign_id))
    or private.is_org_member(private.campaign_org(campaign_id))
    or private.is_finance() or private.is_admin()
  );
create policy "expenses: membros registram" on public.expenses
  for insert to authenticated
  with check (
    (private.is_org_member(private.campaign_org(campaign_id)) or private.is_finance())
    and submitted_by = auth.uid()
  );
create policy "expenses: membros editam rascunho" on public.expenses
  for update to authenticated
  using (private.is_org_member(private.campaign_org(campaign_id)) and status = 'draft')
  with check (private.is_org_member(private.campaign_org(campaign_id)) and status in ('draft', 'submitted', 'cancelled'));

create policy "expense_approvals: membros e financeiro leem" on public.expense_approvals
  for select to authenticated
  using (
    private.is_finance()
    or exists (select 1 from public.expenses e
               where e.id = expense_id and private.is_org_member(private.campaign_org(e.campaign_id)))
  );

create policy "payouts: membros e financeiro leem" on public.beneficiary_payouts
  for select to authenticated
  using (private.is_org_member(organization_id) or private.is_finance() or private.is_admin());

create policy "reports: públicos quando publicados" on public.reports
  for select to anon, authenticated
  using (
    (is_public and published_at is not null
      and (campaign_id is null or private.campaign_is_public(campaign_id)))
    or private.is_org_member(organization_id)
    or private.is_staff()
  );
create policy "reports: membros criam (privado)" on public.reports
  for insert to authenticated
  with check (private.is_org_member(organization_id) and created_by = auth.uid()
              and not is_public and published_at is null);
create policy "reports: equipe publica" on public.reports
  for update to authenticated using (private.is_reviewer()) with check (private.is_reviewer());

create policy "complaints: qualquer pessoa denuncia" on public.complaints
  for insert to anon, authenticated
  with check (
    (reporter_user_id is null or reporter_user_id = auth.uid())
    and status = 'open' and handled_by is null and resolution_note is null
  );
create policy "complaints: denunciante e equipe leem" on public.complaints
  for select to authenticated
  using (reporter_user_id = auth.uid() or private.is_staff());
create policy "complaints: equipe trata" on public.complaints
  for update to authenticated using (private.is_staff()) with check (private.is_staff());

create policy "bank_statement: financeiro" on public.bank_statement_entries
  for all to authenticated
  using (private.is_finance()) with check (private.is_finance() and imported_by = auth.uid());
