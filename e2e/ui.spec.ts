// Sprint 002, public pages (no session): visual structure, accessibility, responsive layout and self-hosted assets.
import { expect, test } from "@playwright/test";
import { VIEWPORTS, expectNoAxeViolations, expectNoHorizontalScroll, snapshot } from "./a11y";

const PUBLIC_PAGES = ["/", "/login", "/signup", "/forgot-password", "/denied", "/auth/confirm"];

test("login keeps its fields and actions and has no external sign-in options", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("img", { name: "Mini CRM" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inicia sesión");
  await expect(page.getByLabel("Correo")).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Contraseña")).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Olvidé mi contraseña" })).toHaveAttribute("href", "/forgot-password");
  await expect(page.getByRole("link", { name: "Registrar correo autorizado" })).toHaveAttribute("href", "/signup");
  await expect(page.getByText(/Google|Facebook|Regístrate gratis/)).toHaveCount(0);
});

test("an email link returned to the Site URL root reaches /auth/confirm with only its code or error", async ({ page }) => {
  await page.goto("/?code=pkce-forged&next=https://evil.example");
  await expect(page).toHaveURL(/\/auth\/confirm\?code=pkce-forged$/);
  await expect(page.getByRole("button", { name: "Continuar" })).toBeVisible();
  await page.goto("/?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
  await expect(page).toHaveURL(/\/auth\/confirm\?error_code=otp_expired$/);
  await expect(page.getByText("El enlace no es válido, caducó o ya se usó")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Iniciar sesión" })).toBeVisible();
});

test("password visibility toggle is a pressed-state button that keeps the field", async ({ page }) => {
  await page.goto("/login");
  const toggle = page.getByRole("button", { name: "Mostrar" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Contraseña")).toHaveAttribute("type", "text");
  await toggle.click();
  await expect(page.getByLabel("Contraseña")).toHaveAttribute("type", "password");
});

test("errors are announced with text, not colour alone", async ({ page }) => {
  await page.goto("/login?error=1");
  // Next.js adds its own empty route announcer with role="alert"; select the form message.
  const alert = page.getByRole("alert").filter({ hasText: "Correo" });
  await expect(alert).toHaveText("Correo o contraseña incorrectos.");
  await expect(alert.locator("svg")).toHaveCount(1);
});

for (const path of PUBLIC_PAGES) {
  test(`axe finds no WCAG A/AA violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expectNoAxeViolations(page);
  });
}

test("axe passes on the login error state", async ({ page }) => {
  await page.goto("/login?error=1");
  await expectNoAxeViolations(page);
});

for (const vp of VIEWPORTS) {
  test(`login fits ${vp.name} px without horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/login");
    await expectNoHorizontalScroll(page);
    await expect(page.getByRole("button", { name: "Entrar" })).toBeInViewport();
    await snapshot(page, `login-${vp.name}`);
  });
}

test("keyboard focus is visible on the login form", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Correo").focus();
  const outline = await page.getByLabel("Correo").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});

test("fonts and assets are served from the app origin only", async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith("data:")) external.push(r.url());
  });
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  expect(external).toEqual([]);
});

test("Mini CRM font stacks apply: Outfit for headings, Inter for text, forms and buttons, both self-hosted", async ({ page, baseURL }) => {
  const fontFiles: string[] = [];
  page.on("response", (r) => {
    if (r.request().resourceType() === "font") fontFiles.push(r.url());
  });
  await page.goto("/login");
  await page.evaluate(() => document.fonts.ready);
  const family = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
  // Tokens exactly as defined for the Mini CRM.
  const token = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
  expect(await token("--app-font-display")).toBe('"Outfit", "Poppins", sans-serif');
  expect(await token("--app-font-body")).toBe('"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif');
  expect(await token("--app-font-mono")).toBe('"JetBrains Mono", "SFMono-Regular", Menlo, monospace');
  // Applied stacks (Chrome reports BlinkMacSystemFont as "system-ui" in computed styles).
  expect(await family("h1")).toBe("Outfit, Poppins, sans-serif");
  const body = await family("body");
  expect(body).toMatch(/^Inter, -apple-system, .+, "Segoe UI", sans-serif$/);
  for (const selector of ["label", "input", "button[type=submit]", "a"]) expect(await family(selector)).toBe(body);
  // The faces named in the stacks are the self-hosted next/font files, loaded from this origin.
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family}:${f.weight}`));
  expect(loaded.join(" ")).toMatch(/Outfit:600/);
  expect(loaded.join(" ")).toMatch(/Inter:400/);
  expect(await page.evaluate(() => document.fonts.check('600 24px "Outfit"') && document.fonts.check('16px "Inter"'))).toBe(true);
  expect(fontFiles.length).toBeGreaterThan(0);
  for (const url of fontFiles) expect(url.startsWith(`${baseURL}/_next/static/media/`)).toBe(true);
  // Mono is a token only: no JetBrains Mono or Poppins file is ever requested.
  expect(fontFiles.join(" ")).not.toMatch(/jetbrains|poppins/i);
});

test("/app without a session redirects and sends no shell markup", async ({ request }) => {
  const res = await request.get("/app", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toMatch(/\/login$/);
  expect(await res.text()).not.toMatch(/sidebar|Cerrar sesión|Indicadores/);
});

// Sprints 003–004: every new route is behind the session as well and leaks neither the shell nor data.
for (const path of ["/app/pipeline", "/app/seguimientos", "/app/seguimientos?vista=abandonadas", "/app/contactos", "/app/contactos/nuevo", "/app/oportunidades/6f1c2c8e-1b2a-4c3d-9e8f-0a1b2c3d4e5f", "/app/oportunidades/nueva?contacto=6f1c2c8e-1b2a-4c3d-9e8f-0a1b2c3d4e5f"]) {
  test(`${path} without a session redirects to /login`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/login$/);
    expect(await res.text()).not.toMatch(/sidebar|Cerrar sesión|Pipeline|Contactos|Seguimientos/);
  });
}
