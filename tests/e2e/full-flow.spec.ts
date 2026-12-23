import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/**
 * Fluxo completo com Supabase local (supabase start) + provedor sandbox.
 * Pré-requisitos: NEXT_PUBLIC_SUPABASE_URL (local), SUPABASE_SECRET_KEY,
 * PAYMENT_PROVIDER=sandbox e o app buildado com essas variáveis.
 *
 * Os dados são criados apenas no banco local de teste e apagados ao recriar o ambiente.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// O teste cria usuários e campanhas: só roda contra um Supabase na própria máquina, nunca no de produção.
test.skip(!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url), "Requer Supabase local. Ver docs/RELATORIO-TESTES.md.");

const secret = process.env.SUPABASE_SECRET_KEY!;

test("doador doa via PIX (sandbox), pagamento confirmado pelo servidor e total atualizado", async ({ page }) => {
  const admin = createClient(url, secret, { auth: { persistSession: false } });
  const suffix = randomUUID().slice(0, 8);

  // Fixture: organização aprovada + campanha publicada, criada direto no banco de teste
  // (o fluxo de aprovação humana é coberto pelos testes de banco).
  const { data: owner } = await admin.auth.admin.createUser({ email: `ong-${suffix}@teste.local`, password: "SenhaForte123", email_confirm: true });
  const donorEmail = `doador-${suffix}@teste.local`;
  await admin.auth.admin.createUser({ email: donorEmail, password: "SenhaForte123", email_confirm: true });
  const { data: seed, error } = await admin.rpc("e2e_seed_published_campaign", { p_owner: owner.user!.id, p_suffix: suffix });
  expect(error, "crie a função e2e_seed_published_campaign com supabase/tests/e2e-seed.sql").toBeNull();
  const slug = String(seed);

  await page.goto(`/entrar?next=/campanhas/${slug}/doar`);
  await page.getByLabel("E-mail").fill(donorEmail);
  await page.getByLabel("Senha").fill("SenhaForte123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(new RegExp(`/campanhas/${slug}/doar`));

  await page.getByText("R$ 50").click();
  await page.getByLabel("Nome completo").fill("Maria Teste");
  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-25");
  await page.getByText("Li e aceito a").click();
  await page.getByRole("button", { name: /Doar R\$\s?50,00 com PIX/ }).click();

  await expect(page.getByText("Ambiente de testes (sandbox)")).toBeVisible();
  // Antes da confirmação do servidor, nada foi contabilizado.
  await page.goto(`/campanhas/${slug}`);
  await expect(page.getByText("R$ 0,00").first()).toBeVisible();

  await page.goBack();
  await page.getByRole("button", { name: "Simular pagamento confirmado (sandbox)" }).click();
  await expect(page.getByText("Doação confirmada. Obrigado!")).toBeVisible({ timeout: 15_000 });

  await page.goto(`/campanhas/${slug}`);
  await expect(page.getByText("R$ 50,00").first()).toBeVisible();

  await page.goto("/minha-conta");
  await expect(page.getByText(/REC-\d{4}-\d{8}/)).toBeVisible();
});
