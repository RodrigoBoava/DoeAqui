/** Cadastro e campanha enviados juntos (migration 0011). */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { buildWorld, createCampaign, createDonation, type World } from "./world";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});
afterAll(() => w?.db.close());

const user = (id: string, mfa = false) => ({ kind: "user", id, mfa }) as const;

async function person(email: string) {
  const id = await w.db.createUser(email);
  const org = await w.db.as(user(id), async (c) =>
    (await c.query(
      `insert into public.organizations (slug, public_name, type, city, state, created_by)
       values ($1, 'Maria Souza', 'pessoa_fisica', 'Itu', 'SP', $2) returning id`, [`p-${randomUUID().slice(0, 8)}`, id])).rows[0].id as string);
  return { id, org };
}
const complete = (p: { id: string; org: string }) =>
  w.db.as(user(p.id), async (c) => {
    await c.query(`update public.organization_private_details set responsible_cpf = '52998224725', independent_declaration_accepted_at = now() where organization_id = $1`, [p.org]);
    await c.query(
      `insert into public.organization_documents (organization_id, document_type, storage_path, file_name, mime_type, size_bytes, uploaded_by)
       values ($1::uuid, 'responsible_id', $1::text || '/' || gen_random_uuid() || '.jpg', 'rg.jpg', 'image/jpeg', 10, $2)`, [p.org, p.id]);
  });
const send = (p: { id: string }, campaign: string) => w.db.as(user(p.id), (c) => c.query(`select public.submit_fundraiser($1)`, [campaign]));
const state = async (campaign: string) =>
  (await w.db.admin.query(`select c.status, o.verification_status as org from public.campaigns c join public.organizations o on o.id = c.organization_id where c.id = $1`, [campaign])).rows[0];

it("envia cadastro e campanha juntos; publicar e receber doações ainda exigem aprovação", async () => {
  const p = await person("junto@teste.local");
  const campaign = await createCampaign(w.db, p.id, p.org, w.categoryId, "tudo-junto");
  await expect(send(p, campaign)).rejects.toThrow(/documento/);
  expect(await state(campaign)).toEqual({ status: "draft", org: "draft" });

  await complete(p);
  await send(p, campaign);
  expect(await state(campaign)).toEqual({ status: "submitted", org: "submitted" });

  const rev = user(w.users.reviewer, true);
  const move = (to: string) => w.db.as(rev, (c) => c.query(`select public.transition_campaign($1, $2)`, [campaign, to]));
  await move("under_review");
  await move("approved");
  await expect(move("published")).rejects.toThrow(/não está aprovada/);
  await expect(createDonation(w.db, campaign)).rejects.toThrow(/não está recebendo/);
  await w.db.as(rev, async (c) => {
    await c.query(`select public.review_organization($1, 'under_review')`, [p.org]);
    await c.query(`select public.review_organization($1, 'approved')`, [p.org]);
  });
  await move("published");
  expect((await state(campaign)).status).toBe("published");
});

it("falha na campanha não deixa o cadastro enviado pela metade", async () => {
  const p = await person("metade@teste.local");
  await complete(p);
  const campaign = await createCampaign(w.db, p.id, p.org, w.categoryId, "sem-foto-nova");
  await w.db.admin.query(`delete from public.campaign_media where campaign_id = $1`, [campaign]);
  await expect(send(p, campaign)).rejects.toThrow(/ao menos uma foto/);
  expect(await state(campaign)).toEqual({ status: "draft", org: "draft" });
});

it("ninguém envia nem cria campanha em nome de outra pessoa", async () => {
  const p = await person("dona@teste.local");
  const campaign = await createCampaign(w.db, p.id, p.org, w.categoryId, "da-dona");
  await expect(send({ id: w.users.donor1 }, campaign)).rejects.toThrow(/Sem permissão/);
  await expect(createCampaign(w.db, w.users.donor1, p.org, w.categoryId, "intruso")).rejects.toThrow(/row-level security/);
  await expect(w.db.attempt({ kind: "anon" }, (c) => c.query(`select public.submit_fundraiser($1)`, [campaign]))).rejects.toThrow(/permission denied/);
});
