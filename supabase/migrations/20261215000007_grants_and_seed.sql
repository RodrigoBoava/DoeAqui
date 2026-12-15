-- =============================================================================
-- 0007 — Privilégios explícitos (menor privilégio) e dados de domínio
-- =============================================================================
-- O Supabase concede ALL em tabelas novas para anon/authenticated por padrão.
-- Aqui revogamos tudo e concedemos apenas o necessário, inclusive por coluna.
-- IMPORTANTE: toda migration futura deve declarar os GRANTs das novas tabelas.
-- =============================================================================

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to anon, authenticated, service_role;

-- Helpers usados em políticas RLS
revoke all on all functions in schema private from public;
grant execute on function
  private.has_mfa(), private.has_role_raw(text), private.has_role(text),
  private.is_admin(), private.is_reviewer(), private.is_finance(), private.is_staff(),
  private.is_org_member(uuid), private.can_manage_org(uuid), private.org_is_approved(uuid),
  private.campaign_is_public(uuid), private.campaign_org(uuid), private.campaign_status_of(uuid),
  private.path_owner(text)
to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- anon (visitante): leitura pública com colunas explícitas + denúncias/LGPD
-- -----------------------------------------------------------------------------
grant select (id, parent_id, slug, name, description, icon, is_active, sort_order)
  on public.campaign_categories to anon;
grant select (id, slug, public_name, type, description, city, state, website, social_links,
              logo_path, verification_status, verified_at)
  on public.organizations to anon;
grant select (id, slug, organization_id, category_id, title, summary, story, need_description,
              objective, goal_amount_cents, currency, starts_at, ends_at, city, state,
              latitude, longitude, surplus_policy, show_donor_count, status, published_at,
              completed_at, created_at)
  on public.campaigns to anon;
grant select (id, campaign_id, kind, storage_path, alt_text, is_cover, sort_order)
  on public.campaign_media to anon;
grant select (id, campaign_id, title, body, is_public, created_at)
  on public.campaign_updates to anon;
grant select (id, campaign_id, category, description, planned_amount_cents, sort_order)
  on public.campaign_expense_budgets to anon;
grant select (id, campaign_id, description, category, amount_cents, expense_date, supplier_name,
              receipt_is_public, status, created_at)
  on public.expenses to anon;
grant select (id, organization_id, campaign_id, title, summary, period_start, period_end,
              is_public, published_at)
  on public.reports to anon;
grant select (key, value, is_public) on public.platform_settings to anon;
grant insert (campaign_id, organization_id, reporter_email, reason, description)
  on public.complaints to anon;
grant insert (contact_email, request_type, details) on public.privacy_requests to anon;

-- -----------------------------------------------------------------------------
-- authenticated: RLS limita as linhas; GRANT limita colunas graváveis
-- -----------------------------------------------------------------------------
grant select on all tables in schema public to authenticated;

grant update (full_name, display_name, phone, avatar_url, donate_anonymously_by_default, accepts_email_updates)
  on public.profiles to authenticated;
grant insert, delete on public.user_roles to authenticated;
grant update (value, description, updated_by) on public.platform_settings to authenticated;
grant insert (user_id, consent_type, document_version, granted) on public.consents to authenticated;
grant insert (user_id, contact_email, request_type, details) on public.privacy_requests to authenticated;
grant update (status, handled_by, response_note) on public.privacy_requests to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant insert (slug, public_name, type, description, city, state, website, social_links, logo_path, created_by)
  on public.organizations to authenticated;
grant update (public_name, description, city, state, website, social_links, logo_path)
  on public.organizations to authenticated;
grant update (legal_name, cnpj, responsible_name, responsible_cpf, contact_email, contact_phone,
              private_address, bank_account, activity_references, independent_declaration_accepted_at)
  on public.organization_private_details to authenticated;
grant insert (organization_id, user_id, member_role), delete on public.organization_members to authenticated;
grant insert (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
  on public.organization_documents to authenticated;
grant update (review_status) on public.organization_documents to authenticated;

grant insert (parent_id, slug, name, description, icon, is_active, sort_order) on public.campaign_categories to authenticated;
grant update (parent_id, name, description, icon, is_active, sort_order) on public.campaign_categories to authenticated;

grant insert (slug, organization_id, category_id, title, summary, story, need_description, objective,
              goal_amount_cents, starts_at, ends_at, city, state, latitude, longitude,
              surplus_policy, show_donor_count, created_by)
  on public.campaigns to authenticated;
grant update (category_id, title, summary, story, need_description, objective, goal_amount_cents,
              starts_at, ends_at, city, state, latitude, longitude, surplus_policy, show_donor_count)
  on public.campaigns to authenticated;
grant insert (campaign_id, kind, storage_path, alt_text, usage_authorized, is_cover, sort_order), delete
  on public.campaign_media to authenticated;
grant insert (campaign_id, title, body, author_id, is_public) on public.campaign_updates to authenticated;
grant insert (campaign_id, category, description, planned_amount_cents, sort_order),
      update (category, description, planned_amount_cents, sort_order), delete
  on public.campaign_expense_budgets to authenticated;

grant insert (campaign_id, description, category, amount_cents, expense_date, supplier_name,
              receipt_path, receipt_is_public, status, submitted_by, notes)
  on public.expenses to authenticated;
grant update (description, category, amount_cents, expense_date, supplier_name, receipt_path,
              receipt_is_public, status, notes)
  on public.expenses to authenticated;

grant insert (organization_id, campaign_id, title, summary, period_start, period_end, file_path, is_public, created_by)
  on public.reports to authenticated;
grant update (title, summary, is_public, published_at) on public.reports to authenticated;

grant insert (campaign_id, organization_id, reporter_user_id, reporter_email, reason, description)
  on public.complaints to authenticated;
grant update (status, handled_by, resolution_note) on public.complaints to authenticated;

grant insert (account_label, occurred_on, description, amount_cents, external_id, imported_by)
  on public.bank_statement_entries to authenticated;
grant update (matched_transaction_id, matched_payout_id, match_note) on public.bank_statement_entries to authenticated;

-- Funções de fluxo (cada uma valida o papel internamente)
grant execute on function
  public.submit_organization_for_review(uuid),
  public.review_organization(uuid, public.verification_status, text, text),
  public.get_organization_verification_history(uuid),
  public.submit_campaign_for_review(uuid),
  public.transition_campaign(uuid, public.campaign_status, text),
  public.request_refund(uuid, bigint, text),
  public.reverse_ledger_entry(uuid, text),
  public.create_ledger_adjustment(uuid, bigint, text, text),
  public.cancel_my_recurring_donation(uuid),
  public.review_expense(uuid, text, text),
  public.request_payout(uuid, bigint, text),
  public.review_payout(uuid, public.payout_status, text),
  public.mark_payout_paid(uuid, text, text),
  public.get_admin_dashboard(),
  public.payment_transition_allowed(public.payment_status, public.payment_status)
to authenticated;

grant execute on function
  public.get_campaign_public_stats(uuid[]),
  public.get_campaign_public_donors(uuid, integer),
  public.get_platform_impact()
to anon, authenticated;

-- Somente o servidor confirma pagamentos.
grant execute on function public.apply_payment_update(uuid, public.payment_status, bigint, bigint, text, bigint)
  to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- -----------------------------------------------------------------------------
-- Dados de domínio (não são dados fictícios de campanhas)
-- -----------------------------------------------------------------------------
insert into public.roles (code, name, description, is_staff) values
  ('admin', 'Administrador', 'Gestão de usuários, papéis e configurações.', true),
  ('reviewer', 'Analista', 'Análise de beneficiários e campanhas.', true),
  ('finance', 'Financeiro', 'Aprovação de despesas, repasses e conciliação.', true),
  ('beneficiary', 'Beneficiário', 'Membro de organização beneficiária.', false)
on conflict (code) do nothing;

with cause as (
  insert into public.campaign_categories (slug, name, description, icon, sort_order)
  values ('protecao-animal', 'Proteção animal', 'Canis, ONGs e protetores independentes.', 'paw-print', 1)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.campaign_categories (parent_id, slug, name, icon, sort_order)
select cause.id, v.slug, v.name, v.icon, v.ord
from cause, (values
  ('resgate', 'Resgate de animais', 'siren', 1),
  ('tratamento-veterinario', 'Tratamentos veterinários', 'stethoscope', 2),
  ('cirurgias', 'Cirurgias', 'heart-pulse', 3),
  ('medicamentos', 'Medicamentos', 'pill', 4),
  ('alimentacao', 'Alimentação', 'bone', 5),
  ('abrigos', 'Construção e manutenção de abrigos', 'house', 6),
  ('castracao', 'Castração', 'scissors', 7),
  ('reabilitacao-adocao', 'Reabilitação e adoção', 'hand-heart', 8)
) as v(slug, name, icon, ord)
on conflict (slug) do nothing;

-- Causas futuras: cadastradas como inativas, prontas para ativar pelo painel.
insert into public.campaign_categories (slug, name, icon, sort_order, is_active) values
  ('criancas', 'Crianças', 'baby', 10, false),
  ('educacao', 'Educação', 'graduation-cap', 11, false),
  ('saude', 'Saúde', 'activity', 12, false),
  ('familias-vulnerabilidade', 'Famílias em vulnerabilidade', 'users', 13, false),
  ('situacao-de-rua', 'Pessoas em situação de rua', 'home', 14, false),
  ('idosos', 'Idosos', 'heart-handshake', 15, false),
  ('meio-ambiente', 'Meio ambiente', 'leaf', 16, false),
  ('emergencias', 'Emergências e desastres', 'life-buoy', 17, false)
on conflict (slug) do nothing;

insert into public.platform_settings (key, value, is_public, description) values
  ('donations.suggested_amounts_cents', '[1000, 2500, 5000, 10000, 20000]', true, 'Valores sugeridos no formulário de doação.'),
  ('donations.min_amount_cents', '500', true, 'Valor mínimo de doação.'),
  ('donations.max_amount_cents', '5000000', true, 'Valor máximo por doação (antifraude).'),
  ('donations.guest_enabled', 'false', true, 'Doação sem cadastro. Ativar somente após validação jurídica/operacional.'),
  ('donations.recurring_enabled', 'false', true, 'Doação recorrente. Ativar após aprovação do gateway.'),
  ('donations.card_enabled', 'false', true, 'Cartão de crédito. Ativar após homologação no gateway.'),
  ('donations.pix_enabled', 'true', true, 'PIX.'),
  ('transparency.show_donor_names', 'true', true, 'Exibir nomes de doadores que optaram por aparecer.'),
  ('payouts.automatic_enabled', 'false', false, 'Transferências automáticas. Bloqueado até aprovação jurídica e do gateway.'),
  ('institution.receipt_identity', '{}', false, 'Identificação institucional impressa no recibo. Preencher com dados REAIS da associação.')
on conflict (key) do nothing;
