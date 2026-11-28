// Sprint 011: the dashboard on Inicio against the Docker app with a real Supabase Auth session. The database is shared
// with the other `crm` phase specs, so the checks are deltas: read, insert synthetic rows as crm_poc_app through
// E2E_APP_DB_URL (D-004-12), reload, compare. Also the period tabs, the operation links, axe and the three widths.
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectNoAxeViolations, expectNoHorizontalScroll, settled, snapshot, VIEWPORTS } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const PASSWORD = "Owner-chosen-password-1-new";
// The `user` of the run (see purchase-review.spec.ts): sees the pending count but not the admin link.
const TWO = `two.${RUN}@example.test`;
const PW_TWO = "Owner-two-password-123";
const APP_DB = process.env.E2E_APP_DB_URL;

test.skip(process.env.E2E_PHASE !== "crm", "runs inside scripts/auth-e2e.sh (crm phase)");
test.describe.configure({ mode: "serial" });

const sql = APP_DB ? postgres(APP_DB, { max: 1, onnotice: () => {} }) : undefined;
test.afterAll(async () => sql?.end());

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ONE);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

const metric = async (page: Page, title: string) => Number((await page.locator(`li[data-metric="${title}"] [data-metric-value]`).innerText()).replace(/\D/g, ""));

test("a converted opportunity and an overdue one move the indicators by exactly one", async ({ page }, info) => {
  const tag = `${RUN}.${info.retry}`;
  await login(page);
  await page.goto("/app?periodo=todo");
  await settled(page);
  const before = {
    generated: await metric(page, "Oportunidades generadas"),
    converted: await metric(page, "Oportunidades convertidas"),
    overdue: await metric(page, "Vencidas"),
  };

  const [c] = await sql!`insert into contacts (display_name) values (${`[syn] Dashboard ${tag}`}) returning id`;
  const [won] = await sql!`insert into opportunities (contact_id, title, stage, created_at, won_at)
    values (${c.id}, ${`[syn] Convertida ${tag}`}, 'ganada', now() - interval '2 days', now() - interval '1 day') returning id`;
  const [s] = await sql!`insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at)
    values (${c.id}, ${`syn-${tag}-dash`}, 'confirmed', '10.00', 'MXN', now() - interval '1 day') returning id`;
  await sql!`insert into attributions (sale_id, opportunity_id) values (${s.id}, ${won.id})`;
  await sql!`insert into opportunities (contact_id, title, next_contact_at) values (${c.id}, ${`[syn] Vencida ${tag}`}, now() - interval '1 hour')`;

  await page.reload();
  await settled(page);
  expect(await metric(page, "Oportunidades generadas")).toBe(before.generated + 2);
  expect(await metric(page, "Oportunidades convertidas")).toBe(before.converted + 1);
  expect(await metric(page, "Vencidas")).toBe(before.overdue + 1);
  await expect(page.getByTestId("sales-table").locator('tr[data-sale-class="atribuida"]')).not.toHaveCount(0);
  await expect(page.getByText("Tiempo desde la primera oportunidad registrada hasta la compra")).toBeVisible();
});

test("a purchase pending review is counted apart and never moves the confirmed sales (AC-DSH-04)", async ({ page, browser }, info) => {
  const tag = `${RUN}.${info.retry}`;
  const pending = async (p: Page) => Number(await p.getByTestId("pending-purchases").locator("[data-pending-count]").innerText());
  const confirmed = async (p: Page) => {
    const row = p.getByTestId("sales-table").locator('tr[data-sale-class="total"]');
    return (await row.count()) ? await row.innerText() : "";
  };
  await login(page);
  await page.goto("/app?periodo=todo");
  await settled(page);
  const before = { pending: await pending(page), confirmed: await confirmed(page), converted: await metric(page, "Oportunidades convertidas") };

  const [c] = await sql!`insert into contacts (display_name) values (${`[syn] Pendiente ${tag}`}) returning id`;
  await sql!`insert into opportunities (contact_id, title, created_at) values (${c.id}, ${`[syn] Antes de la compra ${tag}`}, now() - interval '3 days')`;
  await sql!`insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at)
    values (${c.id}, ${`syn-${tag}-pendiente`}, 'pending_review', '25.00', 'MXN', now() - interval '1 day')`;

  await page.reload();
  await settled(page);
  expect(await pending(page)).toBe(before.pending + 1);
  expect(await confirmed(page)).toBe(before.confirmed);
  expect(await metric(page, "Oportunidades convertidas")).toBe(before.converted);
  // Only an admin can resolve it, so only an admin gets the link.
  await expect(page.getByTestId("pending-purchases").getByRole("link", { name: "Revisarlas" })).toHaveAttribute("href", "/app/admin/compras");
  const other = await browser.newPage();
  await other.goto("/login");
  await other.getByLabel("Correo").fill(TWO);
  await other.getByLabel("Contraseña").fill(PW_TWO);
  await Promise.all([other.waitForURL(/\/app$/), other.getByRole("button", { name: "Entrar" }).click()]);
  await expect(other.getByTestId("pending-purchases")).toBeVisible();
  await expect(other.getByTestId("pending-purchases").getByRole("link")).toHaveCount(0);
  await other.close();
});

test("period tabs: 30 days by default, the others in the URL; operation links open their lists", async ({ page }) => {
  await login(page);
  const tabs = page.getByRole("navigation", { name: "Periodo" });
  await expect(tabs.getByRole("link", { name: "Últimos 30 días" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Últimos 7 días" }).click();
  await expect(page).toHaveURL(/\/app\?periodo=7d$/);
  await expect(tabs.getByRole("link", { name: "Últimos 7 días" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("cohort-range")).toContainText("Oportunidades creadas del ");
  await tabs.getByRole("link", { name: "Todo" }).click();
  await expect(page.getByTestId("cohort-range")).toContainText("todo el historial");
  await expect(page.getByRole("link", { name: "Vencidas" })).toHaveAttribute("href", "/app/seguimientos?vista=vencidas");
  await expect(page.getByRole("link", { name: "Sin responsable" })).toHaveAttribute("href", "/app/pipeline?responsable=sin");
});

test("responsive and accessible at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto("/app?periodo=todo");
    await expectNoHorizontalScroll(page);
  }
  await expectNoAxeViolations(page);
  await snapshot(page, "dashboard-375");
});
