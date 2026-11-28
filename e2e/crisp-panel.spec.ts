// Sprint 005: the Crisp block of the opportunity detail (link to the conversation and the AI snapshot) against the
// Docker app with a real Supabase Auth session. Runs in the `crm` phase of scripts/auth-e2e.sh. Fixtures are inserted as
// crm_poc_app through E2E_APP_DB_URL (D-004-12). Synthetic data only.
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectNoAxeViolations, expectNoHorizontalScroll, snapshot, VIEWPORTS } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const PASSWORD = "Owner-chosen-password-1-new";
const APP_DB = process.env.E2E_APP_DB_URL;

test.skip(process.env.E2E_PHASE !== "crm", "runs inside scripts/auth-e2e.sh (crm phase)");
test.describe.configure({ mode: "serial" });

const sql = APP_DB ? postgres(APP_DB, { max: 1, onnotice: () => {} }) : undefined;
test.afterAll(async () => sql?.end());

let withInsights = "";
let withoutInsights = "";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ONE);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

test.beforeAll(async ({}, info) => {
  const tag = `${RUN}.${info.retry}`;
  const [c] = await sql!`insert into contacts (display_name) values (${`[syn] Cliente Crisp ${tag}`}) returning id`;
  const insights = {
    company: { value: "[syn] Empresa Crisp", basis: "explicit" },
    business_activity: { value: "[syn] Comercio", basis: "inferred" },
    need: { value: "[syn] Recordatorios de pago", basis: "explicit" },
    service_interest: { value: "whatsapp", basis: "explicit" },
    estimated_volume: null,
    summary: "[syn] El prospecto pregunta por precios de WhatsApp.",
    missing_info: ["estimated_volume", "phone"],
    interest_level: { value: "alto", reason: "[syn] Pregunta por precio" },
  };
  const [a] = await sql!`insert into opportunities (contact_id, title, source, crisp_session_id, crisp_website_id, crisp_insights)
    values (${c.id}, ${`[syn] Crisp con resumen ${tag}`}, 'crisp', ${`syn-${tag}-p1`}, 'syn-site', ${sql!.json(insights)}) returning id`;
  const [b] = await sql!`insert into opportunities (contact_id, title, source, crisp_session_id)
    values (${c.id}, ${`[syn] Crisp sin resumen ${tag}`}, 'crisp', ${`syn-${tag}-p2`}) returning id`;
  withInsights = `/app/oportunidades/${a.id}`;
  withoutInsights = `/app/oportunidades/${b.id}`;
});

test("shows the conversation link and the snapshot, with inferred values labelled in text", async ({ page }) => {
  await login(page);
  await page.goto(withInsights);
  const panel = page.getByTestId("crisp-panel");
  await expect(panel.getByRole("heading", { name: "Conversación de Crisp" })).toBeVisible();
  const link = panel.getByRole("link", { name: "Abrir la conversación en Crisp" });
  await expect(link).toHaveAttribute("href", /^https:\/\/app\.crisp\.chat\/website\/syn-site\/inbox\/syn-.+-p1\/$/);
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(panel).toContainText("[syn] Recordatorios de pago");
  await expect(panel).toContainText("WhatsApp");
  await expect(panel).toContainText("[syn] Comercio (inferido)");
  await expect(panel).toContainText("Alto — [syn] Pregunta por precio");
  await expect(panel).toContainText("Volumen estimado, Teléfono");
});

test("without website or snapshot: no link and an explicit empty state", async ({ page }) => {
  await login(page);
  await page.goto(withoutInsights);
  const panel = page.getByTestId("crisp-panel");
  await expect(panel.getByRole("link")).toHaveCount(0);
  await expect(panel).toContainText("Sin resumen automático de la conversación.");
});

test("responsive and accessible at 1440, 1024 and 375 px", async ({ page }) => {
  await login(page);
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto(withInsights);
    await expectNoHorizontalScroll(page);
  }
  await expectNoAxeViolations(page);
  await snapshot(page, "crisp-panel-375");
});
