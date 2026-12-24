/**
 * Fluxos de verificação de beneficiários e de campanhas.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectDbError } from "./harness";
import { buildWorld, createCampaign, type World } from "./world";

let w: World;

beforeAll(async () => {
  w = await buildWorld();
}, 60_000);

afterAll(async () => {
  await w?.db.close();
});

async function newOrg(owner: string, slug: string, type = "ong") {
  return w.db.as({ kind: "user", id: owner }, async (c) =>
    (
      await c.query(
        `insert into public.organizations (slug, public_name, type, city, state, created_by)
         values ($1, 'Org de teste', $2::public.organization_type, 'Itu', 'SP', $3) returning id, verification_status`,
        [slug, type, owner],
      )
    ).rows[0] as { id: string; verification_status: string },
  );
}

describe("cadastro e verificação de beneficiários", () => {
  it("nova organização nasce como rascunho, mesmo se tentar outro status", async () => {
    const user = await w.db.createUser("nova@teste.local");
    await expectDbError(
      w.db.attempt({ kind: "user", id: user }, (c) =>
        c.query(
          `insert into public.organizations (slug, public_name, type, city, state, created_by, verification_status)
           values ('burla', 'Burla', 'ong', 'Itu', 'SP', $1, 'approved')`,
          [user],
        ),
      ),
      "permission denied",
    );
    const org = await newOrg(user, "nova-org");
    expect(org.verification_status).toBe("draft");
  });

  it("não envia para análise sem documentos", async () => {
    const user = await w.db.createUser("semdocs@teste.local");
    const org = await newOrg(user, "sem-docs");
    await expectDbError(
      w.db.attempt({ kind: "user", id: user }, (c) =>
        c.query(`select public.submit_organization_for_review($1)`, [org.id]),
      ),
      "ao menos um documento",
    );
  });

  it("protetor independente: CPF + declaração no lugar do CNPJ", async () => {
    const user = await w.db.createUser("protetor@teste.local");
    const org = await newOrg(user, "protetor-joao", "protetor_independente");
    await w.db.as({ kind: "user", id: user }, (c) =>
      c.query(
        `insert into public.organization_documents
          (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
         values ($1::uuid, 'responsible_id', $1::text || '/rg.pdf', 'rg.pdf', 'application/pdf', 500, $2)`,
        [org.id, user],
      ),
    );
    // Sem CPF/declaração: recusado
    await expectDbError(
      w.db.attempt({ kind: "user", id: user }, (c) => c.query(`select public.submit_organization_for_review($1)`, [org.id])),
      "Dados de identificação incompletos",
    );
    await w.db.as({ kind: "user", id: user }, (c) =>
      c.query(
        `update public.organization_private_details
         set responsible_cpf = '52998224725', independent_declaration_accepted_at = now()
         where organization_id = $1`,
        [org.id],
      ),
    );
    const status = await w.db.as({ kind: "user", id: user }, async (c) =>
      (await c.query(`select public.submit_organization_for_review($1) as s`, [org.id])).rows[0].s,
    );
    expect(status).toBe("submitted");
  });

  it("aprovação exige passar por 'em análise' e reprovação exige justificativa", async () => {
    const rev = { kind: "user", id: w.users.reviewer, mfa: true } as const;
    const { rows } = await w.db.admin.query(
      `select id from public.organizations where slug = 'protetor-joao'`,
    );
    const org = rows[0].id;
    await expectDbError(
      w.db.attempt(rev, (c) => c.query(`select public.review_organization($1, 'approved')`, [org])),
      "não permitida",
    );
    await w.db.as(rev, (c) => c.query(`select public.review_organization($1, 'under_review')`, [org]));
    await expectDbError(
      w.db.attempt(rev, (c) => c.query(`select public.review_organization($1, 'rejected')`, [org])),
      "justificativa",
    );
    await w.db.as(rev, (c) =>
      c.query(`select public.review_organization($1, 'needs_revalidation', 'Envie comprovante de atuação')`, [org]),
    );
    const notes = await w.db.admin.query(
      `select count(*)::int as n from public.notifications n
       join public.organization_members m on m.user_id = n.user_id
       where m.organization_id = $1`,
      [org],
    );
    expect(notes.rows[0].n).toBeGreaterThan(0);
  });

  it("organização suspensa some do público e não publica campanhas", async () => {
    const rev = { kind: "user", id: w.users.reviewer, mfa: true } as const;
    const user = await w.db.createUser("suspensa@teste.local");
    const org = await newOrg(user, "org-suspensa");
    await w.db.as({ kind: "user", id: user }, async (c) => {
      await c.query(`update public.organization_private_details set cnpj = '11444777000161' where organization_id = $1`, [org.id]);
      await c.query(
        `insert into public.organization_documents
          (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
         values ($1::uuid, 'cnpj_card', $1::text || '/c.pdf', 'c.pdf', 'application/pdf', 500, $2)`,
        [org.id, user],
      );
      await c.query(`select public.submit_organization_for_review($1)`, [org.id]);
    });
    await w.db.as(rev, async (c) => {
      await c.query(`select public.review_organization($1, 'under_review')`, [org.id]);
      await c.query(`select public.review_organization($1, 'approved')`, [org.id]);
    });
    const campaign = await createCampaign(w.db, user, org.id, w.categoryId, "campanha-org-suspensa");
    await w.db.as({ kind: "user", id: user }, (c) => c.query(`select public.submit_campaign_for_review($1)`, [campaign]));
    await w.db.as(rev, async (c) => {
      await c.query(`select public.transition_campaign($1, 'under_review')`, [campaign]);
      await c.query(`select public.transition_campaign($1, 'approved')`, [campaign]);
      await c.query(`select public.review_organization($1, 'suspended', 'Denúncia em apuração')`, [org.id]);
    });
    await expectDbError(
      w.db.attempt(rev, (c) => c.query(`select public.transition_campaign($1, 'published')`, [campaign])),
      "não está aprovada",
    );
    const visible = await w.db.as({ kind: "anon" }, async (c) =>
      (await c.query(`select id from public.organizations where id = $1`, [org.id])).rows,
    );
    expect(visible).toHaveLength(0);
  });
});

describe("campanhas", () => {
  it("cadastro não aprovado monta rascunho, mas não envia sozinho; suspenso nem cria", async () => {
    const user = await w.db.createUser("naoaprovada@teste.local");
    const org = await newOrg(user, "nao-aprovada");
    const id = await createCampaign(w.db, user, org.id, w.categoryId, "campanha-rascunho");
    await expectDbError(
      w.db.attempt({ kind: "user", id: user }, (c) => c.query(`select public.submit_campaign_for_review($1)`, [id])),
      "Complete e envie o cadastro",
    );
    await w.db.admin.query(`begin; select set_config('app.workflow', 'organization', true);
      update public.organizations set verification_status = 'suspended' where id = '${org.id}'; commit;`);
    await expectDbError(createCampaign(w.db, user, org.id, w.categoryId, "campanha-proibida"), "row-level security");
  });

  it("envio exige foto e orçamento; só rascunho é editável", async () => {
    const owner = { kind: "user", id: w.users.ownerA } as const;
    const id = await w.db.as(owner, async (c) =>
      (
        await c.query(
          `insert into public.campaigns
            (slug, organization_id, category_id, title, summary, story, need_description, objective,
             goal_amount_cents, city, state, created_by)
           values ('sem-foto', $1, $2, 'Campanha sem foto alguma', 'Resumo com tamanho suficiente aqui.',
             repeat('História. ', 10), 'Necessidade descrita aqui.', 'Objetivo claro.', 100000, 'Itu', 'SP', $3)
           returning id`,
          [w.orgA, w.categoryId, w.users.ownerA],
        )
      ).rows[0].id,
    );
    await expectDbError(
      w.db.attempt(owner, (c) => c.query(`select public.submit_campaign_for_review($1)`, [id])),
      "ao menos uma foto",
    );

    const published = w.campaignA;
    const r = await w.db.attempt(owner, (c) =>
      c.query(`update public.campaigns set title = 'Novo título após publicar' where id = $1`, [published]),
    );
    expect(r.rowCount).toBe(0);
  });

  it("solicitar alterações devolve para rascunho com justificativa e histórico", async () => {
    const rev = { kind: "user", id: w.users.reviewer, mfa: true } as const;
    const id = await createCampaign(w.db, w.users.ownerA, w.orgA, w.categoryId, "pedir-ajustes");
    await w.db.as({ kind: "user", id: w.users.ownerA }, (c) => c.query(`select public.submit_campaign_for_review($1)`, [id]));
    await expectDbError(
      w.db.attempt(rev, (c) => c.query(`select public.transition_campaign($1, 'draft')`, [id])),
      "justificativa",
    );
    await w.db.as(rev, (c) => c.query(`select public.transition_campaign($1, 'draft', 'Detalhe melhor o orçamento')`, [id]));
    const { rows } = await w.db.admin.query(
      `select from_status, to_status, reason from public.campaign_status_history where campaign_id = $1 order by created_at`,
      [id],
    );
    expect(rows.map((r) => r.to_status)).toEqual(["submitted", "draft"]);
    await expectDbError(
      w.db.admin.query(`delete from public.campaign_status_history where campaign_id = $1`, [id]),
      "imutáveis",
    );
  });

  it("campanha publicada não volta para rascunho", async () => {
    await expectDbError(
      w.db.attempt({ kind: "user", id: w.users.reviewer, mfa: true }, (c) =>
        c.query(`select public.transition_campaign($1, 'draft', 'Tentativa')`, [w.campaignA]),
      ),
      "não permitida",
    );
  });
});
