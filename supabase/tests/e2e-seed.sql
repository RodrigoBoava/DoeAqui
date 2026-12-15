-- SOMENTE PARA AMBIENTE LOCAL DE TESTES E2E. NUNCA aplicar em produção.
-- Cria uma organização aprovada e uma campanha publicada para o teste full-flow,
-- passando pelos mesmos fluxos (flags de workflow) que a aplicação usa.
-- Uso: psql "$LOCAL_DB_URL" -f supabase/tests/e2e-seed.sql
-- Também habilita doação PIX no ambiente local.

create or replace function public.e2e_seed_published_campaign(p_owner uuid, p_suffix text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_cat uuid;
  v_campaign uuid;
  v_slug text := 'e2e-campanha-' || p_suffix;
begin
  insert into public.organizations (slug, public_name, type, city, state, created_by)
  values ('e2e-org-' || p_suffix, 'ONG de Teste E2E', 'ong', 'Sorocaba', 'SP', p_owner)
  returning id into v_org;

  perform set_config('app.workflow', 'organization', true);
  update public.organizations set verification_status = 'approved', verified_at = now() where id = v_org;

  select id into v_cat from public.campaign_categories where slug = 'cirurgias';
  insert into public.campaigns (slug, organization_id, category_id, title, summary, story, need_description,
    objective, goal_amount_cents, city, state, created_by)
  values (v_slug, v_org, v_cat, 'Campanha de teste automatizado', 'Campanha criada apenas para teste E2E local.',
    repeat('Texto de teste. ', 10), 'Necessidade de teste local.', 'Objetivo de teste.', 100000, 'Sorocaba', 'SP', p_owner)
  returning id into v_campaign;

  perform set_config('app.workflow', 'campaign', true);
  update public.campaigns set status = 'published', published_at = now() where id = v_campaign;
  perform set_config('app.workflow', '', true);
  return v_slug;
end;
$$;

revoke all on function public.e2e_seed_published_campaign(uuid, text) from public, anon, authenticated;
grant execute on function public.e2e_seed_published_campaign(uuid, text) to service_role;
