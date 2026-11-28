// Sprint 002, authenticated shell. Runs as the last phase of scripts/auth-e2e.sh (E2E_PHASE=shell), after the main and
// after-restart phases, reusing the synthetic user ONE and the password set in the main phase (same E2E_RUN_ID).
import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations, expectNoHorizontalScroll, snapshot } from "./a11y";

const RUN = process.env.E2E_RUN_ID ?? "local";
const ONE = `one.${RUN}@example.test`;
const PASSWORD = "Owner-chosen-password-1-new";

test.skip(process.env.E2E_PHASE !== "shell", "runs inside scripts/auth-e2e.sh (shell phase)");
test.describe.configure({ mode: "serial" });

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(ONE);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await Promise.all([page.waitForURL(/\/app$/), page.getByRole("button", { name: "Entrar" }).click()]);
}

test("desktop shell: expanded sidebar, only implemented modules, user and role in the topbar, empty indicators", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const sidebar = page.getByTestId("sidebar");
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveAttribute("data-compact", "false");
  const nav = page.getByRole("navigation", { name: "Principal" });
  // Sprint 004: Pipeline, Seguimientos and Contactos exist; Reportes still does not (D-002-4). Sprint 012: ONE is an
  // admin, so Administración is listed (admin.spec.ts checks that a `user` does not see it).
  await expect(nav.getByRole("link")).toHaveText(["Inicio", "Pipeline", "Seguimientos", "Contactos", "Administración"]);
  await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("banner").getByText(ONE)).toBeVisible();
  await expect(page.getByRole("banner").getByText("Administrador")).toBeVisible();
  // The product logo is served by the app itself (public/ must be in the Docker image).
  const logo = sidebar.getByRole("img", { name: "Mini CRM" });
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  // Sprint 011: the dashboard computes its indicators (operation 4, conversion 3, purchases 2); e2e/dashboard.spec.ts
  // checks their values.
  await expect(page.locator("li[data-metric]")).toHaveCount(9);
  await expectNoAxeViolations(page);
  await snapshot(page, "shell-1440-expanded");
});

test("compact sidebar: keyboard toggle, tooltip on focus, preference persists, axe passes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const toggle = page.getByRole("button", { name: "Compactar menú" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("sidebar")).toHaveAttribute("data-compact", "true");
  await expect(page.getByRole("button", { name: "Expandir menú" })).toHaveAttribute("aria-expanded", "false");
  const link = page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Inicio" });
  await link.focus();
  await expect(page.getByTestId("sidebar").getByText("Inicio", { exact: true }).last()).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("sidebar")).toHaveAttribute("data-compact", "true");
  await expectNoAxeViolations(page);
  await snapshot(page, "shell-1440-compact");
  await page.getByRole("button", { name: "Expandir menú" }).click();
  await expect(page.getByTestId("sidebar")).toHaveAttribute("data-compact", "false");
});

test("1024 px: sidebar visible and no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await login(page);
  await expect(page.getByTestId("sidebar")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await snapshot(page, "shell-1024");
});

test("375 px: drawer opens from Menú, traps focus, closes with Escape and returns focus", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page);
  await expect(page.getByTestId("sidebar")).toBeHidden();
  await expectNoHorizontalScroll(page);
  await snapshot(page, "shell-375");
  const menu = page.getByRole("button", { name: "Menú", exact: true });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  const drawer = page.getByRole("dialog", { name: "Menú", exact: true });
  await expect(drawer).toBeVisible();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(drawer.getByRole("link", { name: "Inicio" })).toBeVisible();
  await expectNoAxeViolations(page);
  await snapshot(page, "shell-375-drawer");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await drawer.getByRole("button", { name: "Cerrar menú" }).click();
  await expect(drawer).toBeHidden();
});

test("logout from the topbar ends the session", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
});

test("security headers on pages and API, and Spanish 404 pages outside and inside /app (audit 014)", async ({ page, request }) => {
  for (const path of ["/login", "/api/health"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(headers["strict-transport-security"], path).toContain("max-age=");
  }
  const outside = await page.goto("/no-existe-e2e");
  expect(outside?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  // An unknown route under /app has no segment to match, so it gets the public 404, now in Spanish too.
  expect((await page.goto("/app/no-existe-e2e"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  // A record that does not exist (notFound() in the page) keeps the 404 inside the shell.
  expect((await page.goto("/app/contactos/00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "No encontrado" })).toBeVisible();
  await expect(page.getByTestId("sidebar")).toBeVisible();
});
