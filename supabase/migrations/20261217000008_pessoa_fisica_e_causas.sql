-- =============================================================================
-- 0008 — Arrecadações abertas a pessoas físicas (CPF) e novas causas
-- =============================================================================
-- 1. Novo tipo de beneficiário: pessoa física. Qualquer pessoa com CPF pode criar
--    uma arrecadação (para si, para outra pessoa, um animal ou uma causa), mas:
--      - passa pela MESMA verificação humana (CPF + declaração + documentos);
--      - a campanha só é publicada depois da revisão da equipe (fluxo existente);
--      - repasses continuam manuais (ver PENDENCIAS.md, J3 e J12).
-- 2. Causas: "Proteção animal" vira "Animais" (com Cachorros e Gatos) e as demais
--    causas (Saúde e doenças, Crianças, Emergências etc.) são ativadas.
--    Campanhas podem usar uma causa principal ou uma subcategoria.
-- =============================================================================

alter type public.organization_type add value if not exists 'pessoa_fisica';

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

  -- Organizações precisam de CNPJ; pessoas físicas e protetores independentes, de CPF + declaração.
  -- (Comparação por texto: o valor 'pessoa_fisica' é criado nesta mesma migration.)
  if not exists (
    select 1
    from public.organization_private_details d
    join public.organizations o on o.id = d.organization_id
    where d.organization_id = p_organization_id
      and (
        (o.type::text in ('protetor_independente', 'pessoa_fisica')
          and d.responsible_cpf is not null
          and d.independent_declaration_accepted_at is not null)
        or (o.type::text not in ('protetor_independente', 'pessoa_fisica') and d.cnpj is not null)
      )
  ) then
    raise exception 'Dados de identificação incompletos (CNPJ, ou CPF + declaração para pessoa física e protetor independente).'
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

-- -----------------------------------------------------------------------------
-- Causas e subcategorias
-- -----------------------------------------------------------------------------
update public.campaign_categories
   set name = 'Animais',
       description = 'Cachorros, gatos e outros animais: resgate, tratamento, alimentação e abrigo.',
       sort_order = 1
 where slug = 'protecao-animal';

insert into public.campaign_categories (parent_id, slug, name, icon, sort_order)
select c.id, v.slug, v.name, v.icon, v.ord
from public.campaign_categories c, (values
  ('cachorros', 'Cachorros', 'dog', -2),
  ('gatos', 'Gatos', 'cat', -1)
) as v(slug, name, icon, ord)
where c.slug = 'protecao-animal'
on conflict (slug) do nothing;

update public.campaign_categories as c
   set name = v.name, description = v.description, icon = v.icon, sort_order = v.ord, is_active = true
  from (values
    ('saude', 'Saúde e doenças', 'Tratamentos, cirurgias, exames, remédios e equipamentos.', 'activity', 2),
    ('criancas', 'Crianças', 'Saúde, educação e necessidades básicas de crianças.', 'baby', 3),
    ('emergencias', 'Emergências e desastres', 'Enchentes, incêndios, acidentes e outras situações urgentes.', 'life-buoy', 4),
    ('familias-vulnerabilidade', 'Famílias', 'Famílias em situação de vulnerabilidade.', 'users', 5),
    ('educacao', 'Educação', 'Estudos, materiais e projetos educacionais.', 'graduation-cap', 6),
    ('idosos', 'Idosos', 'Cuidado e dignidade para pessoas idosas.', 'heart-handshake', 7),
    ('situacao-de-rua', 'Pessoas em situação de rua', 'Acolhimento, alimentação e reinserção.', 'home', 8),
    ('meio-ambiente', 'Meio ambiente', 'Preservação, reflorestamento e projetos ambientais.', 'leaf', 9)
  ) as v(slug, name, description, icon, ord)
 where c.slug = v.slug;

insert into public.campaign_categories (slug, name, description, icon, sort_order) values
  ('sonhos-e-projetos', 'Sonhos e projetos', 'Projetos pessoais e comunitários que transformam vidas.', 'sparkles', 10),
  ('outras-causas', 'Outras causas', 'Causas que não se encaixam nas demais categorias.', 'heart', 11)
on conflict (slug) do nothing;

insert into public.campaign_categories (parent_id, slug, name, icon, sort_order)
select c.id, v.slug, v.name, v.icon, v.ord
from public.campaign_categories c, (values
  ('tratamento-medico', 'Tratamentos médicos', 'stethoscope', 1),
  ('cirurgias-e-exames', 'Cirurgias e exames', 'heart-pulse', 2),
  ('remedios-e-equipamentos', 'Remédios e equipamentos', 'pill', 3)
) as v(slug, name, icon, ord)
where c.slug = 'saude'
on conflict (slug) do nothing;
