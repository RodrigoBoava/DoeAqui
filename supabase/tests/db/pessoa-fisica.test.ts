/**
 * Arrecadações de pessoa física (migration 0008) e causas.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectDbError } from "./harness";
import { buildWorld, type World } from "./world";

let w: World;

beforeAll(async () => {
  w = await buildWorld();
}, 60_000);

afterAll(async () => {
  await w?.db.close();
});

describe("pessoa física", () => {
  it("cria cadastro como pessoa física e exige CPF + declaração (não CNPJ) para enviar à análise", async () => {
    const user = await w.db.createUser("maria@teste.local");
    const org = await w.db.as({ kind: "user", id: user }, async (c) =>
      (
        await c.query(
          `insert into public.organizations (slug, public_name, type, city, state, created_by)
           values ('maria-souza', 'Maria Souza', 'pessoa_fisica', 'Sorocaba', 'SP', $1) returning id, verification_status`,
          [user],
        )
      ).rows[0] as { id: string; verification_status: string },
    );
    expect(org.verification_status).toBe("draft");

    await w.db.as({ kind: "user", id: user }, (c) =>
      c.query(
        `insert into public.organization_documents
          (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
         values ($1::uuid, 'activity_evidence', $1::text || '/laudo.pdf', 'laudo.pdf', 'application/pdf', 800, $2)`,
        [org.id, user],
      ),
    );

    // Só CPF, sem declaração: recusado
    await w.db.as({ kind: "user", id: user }, (c) =>
      c.query(`update public.organization_private_details set responsible_cpf = '52998224725' where organization_id = $1`, [org.id]),
    );
    await expectDbError(
      w.db.attempt({ kind: "user", id: user }, (c) => c.query(`select public.submit_organization_for_review($1)`, [org.id])),
      "Dados de identificação incompletos",
    );

    await w.db.as({ kind: "user", id: user }, (c) =>
      c.query(
        `update public.organization_private_details set independent_declaration_accepted_at = now() where organization_id = $1`,
        [org.id],
      ),
    );
    const status = await w.db.as({ kind: "user", id: user }, async (c) =>
      (await c.query(`select public.submit_organization_for_review($1) as s`, [org.id])).rows[0].s,
    );
    expect(status).toBe("submitted");
  });

  it("pessoa física não aparece publicamente antes da aprovação", async () => {
    const { rows } = await w.db.as({ kind: "anon" }, (c) =>
      c.query(`select id from public.organizations where slug = 'maria-souza'`),
    );
    expect(rows).toHaveLength(0);
  });

  it("ONG continua exigindo CNPJ", async () => {
    const user = await w.db.createUser("ong-sem-cnpj@teste.local");
    const org = await w.db.as({ kind: "user", id: user }, async (c) =>
      (
        await c.query(
          `insert into public.organizations (slug, public_name, type, city, state, created_by)
           values ('ong-sem-cnpj', 'ONG', 'ong', 'Itu', 'SP', $1) returning id`,
          [user],
        )
      ).rows[0] as { id: string },
    );
    await w.db.as({ kind: "user", id: user }, async (c) => {
      await c.query(
        `insert into public.organization_documents
          (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
         values ($1::uuid, 'bylaws', $1::text || '/estatuto.pdf', 'estatuto.pdf', 'application/pdf', 800, $2)`,
        [org.id, user],
      );
      await c.query(
        `update public.organization_private_details
         set responsible_cpf = '52998224725', independent_declaration_accepted_at = now()
         where organization_id = $1`,
        [org.id],
      );
    });
    await expectDbError(
      w.db.attempt({ kind: "user", id: user }, (c) => c.query(`select public.submit_organization_for_review($1)`, [org.id])),
      "Dados de identificação incompletos",
    );
  });
});

describe("causas", () => {
  it("visitantes veem as causas ativas, com Cachorros e Gatos dentro de Animais", async () => {
    const { rows } = await w.db.as({ kind: "anon" }, (c) =>
      c.query(
        `select c.slug, c.name, p.slug as parent
           from public.campaign_categories c
           left join public.campaign_categories p on p.id = c.parent_id
          where c.is_active
          order by c.sort_order`,
      ),
    );
    const bySlug = new Map(rows.map((r) => [r.slug as string, r]));
    for (const slug of ["protecao-animal", "saude", "criancas", "emergencias", "educacao", "sonhos-e-projetos", "outras-causas"]) {
      expect(bySlug.get(slug), slug).toBeDefined();
      expect(bySlug.get(slug)!.parent, slug).toBeNull();
    }
    expect(bySlug.get("protecao-animal")!.name).toBe("Animais");
    expect(bySlug.get("saude")!.name).toBe("Saúde e doenças");
    expect(bySlug.get("cachorros")!.parent).toBe("protecao-animal");
    expect(bySlug.get("gatos")!.parent).toBe("protecao-animal");
    expect(bySlug.get("tratamento-medico")!.parent).toBe("saude");
  });
});
