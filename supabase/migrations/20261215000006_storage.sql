-- =============================================================================
-- 0006 — Storage: buckets e políticas
-- =============================================================================
-- Caminhos sempre começam com o UUID dono do arquivo:
--   organization-documents/{organization_id}/{uuid}.{ext}   (privado)
--   campaign-media/{campaign_id}/{uuid}.{ext}                (leitura pública)
--   expense-receipts/{campaign_id}/{uuid}.{ext}              (privado, URL assinada)
--   payout-proofs/{campaign_id}/{uuid}.{ext}                 (privado)
--   reports/{organization_id}/{uuid}.pdf                     (privado, URL assinada)
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('organization-documents', 'organization-documents', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('campaign-media', 'campaign-media', true, 5242880,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('expense-receipts', 'expense-receipts', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('payout-proofs', 'payout-proofs', false, 10485760,
    array['application/pdf', 'image/jpeg', 'image/png']),
  ('reports', 'reports', false, 20971520,
    array['application/pdf'])
on conflict (id) do nothing;

-- Converte o primeiro segmento do caminho em UUID sem lançar erro.
create or replace function private.path_owner(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text := split_part(p_name, '/', 1);
begin
  if v_first ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;

-- organization-documents
create policy "org-docs: membros enviam" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'organization-documents' and private.is_org_member(private.path_owner(name)));
create policy "org-docs: membros e analistas leem" on storage.objects
  for select to authenticated
  using (bucket_id = 'organization-documents'
         and (private.is_org_member(private.path_owner(name)) or private.is_reviewer()));

-- campaign-media (leitura pública pelo endpoint público do bucket; escrita só em rascunho)
create policy "media: membros enviam em rascunho" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'campaign-media'
              and private.is_org_member(private.campaign_org(private.path_owner(name)))
              and private.campaign_status_of(private.path_owner(name)) = 'draft');
create policy "media: membros removem em rascunho" on storage.objects
  for delete to authenticated
  using (bucket_id = 'campaign-media'
         and private.is_org_member(private.campaign_org(private.path_owner(name)))
         and private.campaign_status_of(private.path_owner(name)) = 'draft');

-- expense-receipts
create policy "receipts: membros e financeiro enviam" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'expense-receipts'
              and (private.is_org_member(private.campaign_org(private.path_owner(name))) or private.is_finance()));
create policy "receipts: membros e financeiro leem" on storage.objects
  for select to authenticated
  using (bucket_id = 'expense-receipts'
         and (private.is_org_member(private.campaign_org(private.path_owner(name))) or private.is_finance()));

-- payout-proofs
create policy "payout-proofs: financeiro envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payout-proofs' and private.is_finance());
create policy "payout-proofs: membros e financeiro leem" on storage.objects
  for select to authenticated
  using (bucket_id = 'payout-proofs'
         and (private.is_finance() or private.is_org_member(private.campaign_org(private.path_owner(name)))));

-- reports
create policy "reports: membros enviam" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'reports' and private.is_org_member(private.path_owner(name)));
create policy "reports: membros e equipe leem" on storage.objects
  for select to authenticated
  using (bucket_id = 'reports' and (private.is_org_member(private.path_owner(name)) or private.is_staff()));
