import { expect, test, type Page } from "@playwright/test";

/**
 * Testes E2E que rodam SEM banco configurado.
 * Garantem que o site público funciona, é acessível e responsivo, e que não há
 * dados fictícios apresentados como reais.
 */

const PUBLIC_PAGES = [
  "/",
  "/campanhas",
  "/sobre",
  "/como-funciona",
  "/como-ajudamos",
  "/transparencia",
  "/seja-beneficiario",
  "/criar-arrecadacao",
  "/perguntas-frequentes",
  "/politica-de-privacidade",
  "/termos-de-uso",
  "/politica-de-doacoes",
  "/politica-de-reembolso",
  "/contato",
  "/denunciar",
  "/privacidade/solicitacao",
  "/entrar",
  "/cadastrar",
  "/recuperar-senha",
];

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "a página não deve rolar na horizontal").toBeLessThanOrEqual(1);
}

test.describe("páginas públicas", () => {
  for (const path of PUBLIC_PAGES) {
    test(`${path} carrega com um único h1, idioma pt-BR e sem overflow`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
      await expect(page.locator("h1")).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
    });
  }
});

test("nenhuma página pública rola na horizontal, de 320px a 1920px", async ({ page, isMobile }) => {
  test.skip(isMobile, "as larguras são definidas pelo próprio teste");
  test.setTimeout(120_000);
  for (const path of PUBLIC_PAGES) {
    await page.goto(path);
    for (const width of [320, 360, 375, 390, 414, 430, 600, 768, 820, 912, 1024, 1280, 1366, 1440, 1600, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} em ${width}px`).toBeLessThanOrEqual(1);
      // Texto cortado por um bloco com overflow-hidden não gera rolagem; por isso é verificado à parte.
      const clipped = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main h1, main h2, main p, main a, main button"))
          .filter((el) => !el.closest(".overflow-x-auto") && el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .map((el) => el.textContent?.trim().slice(0, 40)),
      );
      expect(clipped, `texto cortado em ${path}, ${width}px`).toEqual([]);
    }
  }
});

test("página inicial explica a proposta e não mostra números inventados", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sua ajuda pode mudar uma história");
  await expect(page.getByText("Quem recebe")).toBeVisible();
  await expect(page.getByText("Como doar")).toBeVisible();
  await expect(page.getByText("Como acompanhar")).toBeVisible();
  // Sem banco: estado vazio honesto e nenhuma seção de impacto com números.
  await expect(page.getByText("As primeiras campanhas estão em análise")).toBeVisible();
  await expect(page.getByText("Impacto calculado a partir do livro financeiro")).toHaveCount(0);
});

test("filtros de campanhas ficam na URL (compartilhável)", async ({ page }) => {
  await page.goto("/campanhas");
  await page.getByLabel("Buscar").fill("cirurgia");
  await page.getByLabel("Estado").selectOption("SP");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/q=cirurgia/);
  await expect(page).toHaveURL(/uf=SP/);
  await expect(page.getByLabel("Buscar")).toHaveValue("cirurgia");
});

test("campanha inexistente mostra 'não encontrada' e não é indexada", async ({ page }) => {
  const response = await page.goto("/campanhas/nao-existe-esta-campanha");
  // Com streaming (Cache Components), o status pode já ter sido enviado como 200;
  // o Next então injeta noindex. O que importa para SEO é o noindex + a tela correta.
  expect([200, 404]).toContain(response?.status());
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
});

test("áreas privadas redirecionam para o login", async ({ page }) => {
  for (const path of ["/minha-conta", "/painel", "/admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrar\?next=/);
  }
});

test("documentos jurídicos são exibidos como minuta", async ({ page }) => {
  await page.goto("/politica-de-privacidade");
  await expect(page.getByText("Minuta em revisão jurídica")).toBeVisible();
});

test("link 'pular para o conteúdo' é o primeiro foco do teclado", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");
  await expect(focused).toHaveText("Pular para o conteúdo");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#conteudo$/);
});

test("todos os campos de formulário têm rótulo acessível", async ({ page }) => {
  for (const path of ["/campanhas", "/criar-arrecadacao", "/cadastrar", "/denunciar", "/privacidade/solicitacao"]) {
    await page.goto(path);
    const unlabeled = await page.evaluate(() =>
      Array.from(document.querySelectorAll("input:not([type=hidden]), select, textarea"))
        .filter((el) => {
          const id = el.getAttribute("id");
          const hasLabel = id && document.querySelector(`label[for="${id}"]`);
          return !hasLabel && !el.closest("label") && !el.getAttribute("aria-label");
        })
        .map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(unlabeled, `campos sem rótulo em ${path}`).toEqual([]);
  }
});

test("imagens têm texto alternativo", async ({ page }) => {
  await page.goto("/");
  const missing = await page.locator("img:not([alt])").count();
  expect(missing).toBe(0);
});

test("menu móvel abre, navega e fecha com Escape", async ({ page, isMobile }) => {
  test.skip(!isMobile, "somente no celular");
  await page.goto("/");
  await page.getByRole("button", { name: "Abrir menu" }).click();
  const nav = page.getByRole("navigation", { name: "Menu móvel" });
  await expect(nav).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nav).toHaveCount(0);
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await nav.getByRole("link", { name: "Transparência" }).click();
  await expect(page).toHaveURL(/\/transparencia$/);
  await expect(page.getByRole("navigation", { name: "Menu móvel" })).toHaveCount(0);
});

test("SEO: robots bloqueia áreas privadas e sitemap lista páginas públicas", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /minha-conta");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/campanhas</loc>");
  expect(sitemap).not.toContain("/admin");
});

test("cabeçalhos de segurança e noindex em área privada", async ({ request }) => {
  const home = await request.get("/");
  expect(home.headers()["x-frame-options"]).toBe("DENY");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["x-powered-by"]).toBeUndefined();
  const login = await request.get("/entrar");
  expect(login.headers()["x-robots-tag"]).toContain("noindex");
});

test("webhook sem autenticação é recusado", async ({ request }) => {
  const res = await request.post("/api/webhooks/payments/asaas", { data: { id: "evt_x", event: "PAYMENT_RECEIVED" } });
  // Sem credenciais configuradas: 503; com credenciais e token inválido: 401. Nunca 200.
  expect([401, 503]).toContain(res.status());
  const unknown = await request.post("/api/webhooks/payments/desconhecido", { data: {} });
  expect(unknown.status()).toBe(404);
});

test("cron de reconciliação exige segredo", async ({ request }) => {
  const res = await request.get("/api/cron/reconcile-payments");
  expect(res.status()).toBe(401);
});
