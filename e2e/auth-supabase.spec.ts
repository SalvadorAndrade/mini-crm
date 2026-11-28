// Auth E2E, identical for Docker and Workers (scripts/auth-e2e.sh), against the local Supabase stack (`supabase start`):
// Auth API, Mailpit and PostgreSQL on loopback. Synthetic addresses only; the secret key is the CLI's local default.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import postgres from "postgres";

const ADMIN_DB = process.env.E2E_ADMIN_DB_URL;
const API = process.env.E2E_SUPABASE_API ?? "http://127.0.0.1:54321";
const MAIL = process.env.E2E_MAILPIT ?? "http://127.0.0.1:54324";
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
const SECRET = process.env.E2E_SUPABASE_SECRET_KEY ?? "";
const PHASE = process.env.E2E_PHASE ?? "main";
const RUN = process.env.E2E_RUN_ID ?? "local";
const STATE = process.env.E2E_STATE_FILE ?? ".e2e/e2e-persist-state.json";
const CONFIRM_URL = `${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/auth/confirm`;

const ONE = `one.${RUN}@example.test`;
const TWO = `two.${RUN}@example.test`;
const THREE = `three.${RUN}@example.test`;
const FOUR = `four.${RUN}@example.test`;
const FIVE = `five.${RUN}@example.test`;
const PW = "Owner-chosen-password-1";
const PW_TWO = "Owner-two-password-123";

test.skip(!ADMIN_DB || !KEY, "requires the local Supabase stack (run scripts/auth-e2e.sh)");
test.describe.configure({ mode: "serial" });

const sql = ADMIN_DB ? postgres(ADMIN_DB, { max: 1, onnotice: () => {} }) : undefined;
test.afterAll(async () => sql?.end());

/**
 * Newest email link of `type` sent to `to`: the default Supabase template ({{ .ConfirmationURL }}), i.e. the Auth
 * verify endpoint, which redirects to /auth/confirm with a PKCE code.
 */
async function emailLink(to: string, type: "signup" | "recovery"): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
        for (const m of list.messages ?? []) {
          const msg = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
          const href = /href="([^"]+)"/.exec(msg.HTML)?.[1]?.replace(/&amp;/g, "&");
          if (href && new URL(href).searchParams.get("type") === type) {
            link = href;
            return true;
          }
        }
        return false;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  await fetch(`${MAIL}/api/v1/messages`, { method: "DELETE" });
  // Every confirmation and recovery email must return to APP_URL/auth/confirm, never to the Site URL fallback.
  expect(new URL(link!).searchParams.get("redirect_to")).toBe(CONFIRM_URL);
  return link!;
}

/** Opens the email link in `page` and, unless told otherwise, presses "Continuar" (the code is exchanged only by POST). */
async function openEmailLink(page: Page, to: string, type: "signup" | "recovery", { press = true } = {}) {
  await page.goto(await emailLink(to, type));
  await expect(page).toHaveURL(/\/auth\/confirm\?code=/);
  await expect(page.getByRole("heading", { name: "Confirmar acceso" })).toBeVisible();
  if (press) await page.getByRole("button", { name: "Continuar" }).click();
}

async function requestRecovery(page: Page, email: string) {
  await page.goto("/forgot-password");
  await page.getByLabel("Correo").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByRole("status")).toContainText("Si el correo tiene una cuenta");
}

/** A third party signs up an allowlisted address directly against the Auth API with a password of their own. */
async function preRegister(email: string, password: string) {
  const res = await fetch(`${API}/auth/v1/signup?redirect_to=${encodeURIComponent(CONFIRM_URL)}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  expect(res.status).toBe(200);
}

/** The owner opens the confirmation link the third party triggered: the address is confirmed, but no session is opened. */
async function ownerOpensThirdPartyLink(page: Page, email: string) {
  await page.goto(await emailLink(email, "signup"));
  await expect(page.getByText("El enlace no es válido, caducó o ya se usó")).toBeVisible();
  expect(await confirmed(email)).toBe(true);
  expect((await authCookies(page.context())).length).toBe(0);
}

const confirmed = async (email: string) =>
  Boolean((await sql!`select email_confirmed_at from auth.users where email = ${email}`)[0]?.email_confirmed_at);

const authUsers = async (email: string) => Number((await sql!`select count(*)::int as n from auth.users where email = ${email}`)[0].n);
const linked = async (email: string) => (await sql!`select auth_user_id from public.users where email = ${email}`)[0]?.auth_user_id ?? null;
const authCookies = async (context: BrowserContext) => (await context.cookies()).filter((c) => c.name.startsWith("sb-"));

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  // Wait for the server action response: the URL may already be /login before its cookies arrive.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/login")),
    page.getByRole("button", { name: "Entrar" }).click(),
  ]);
  await page.waitForLoadState("networkidle");
}

async function signUp(page: Page, email: string) {
  await page.goto("/signup");
  await page.getByLabel("Correo corporativo").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByRole("status")).toContainText("Si el correo está autorizado");
}

async function choosePassword(page: Page, password: string) {
  await expect(page).toHaveURL(/\/set-password$/);
  await page.getByLabel("Contraseña nueva").fill(password);
  await page.getByRole("button", { name: "Guardar" }).click();
}

test.describe("main", () => {
  test.skip(PHASE !== "main");

  test.beforeAll(async () => {
    await sql!`insert into public.users (id, email, role) values (gen_random_uuid()::text, ${ONE}, 'admin'), (gen_random_uuid()::text, ${TWO}, 'user'),
               (gen_random_uuid()::text, ${THREE}, 'user'), (gen_random_uuid()::text, ${FOUR}, 'user'),
               (gen_random_uuid()::text, ${FIVE}, 'user')
               on conflict (email) do nothing`;
  });

  test("an address outside the allowlist is rejected before any Auth user exists, with the generic message", async ({ page }) => {
    await signUp(page, `intruder.${RUN}@example.test`);
    expect(await authUsers(`intruder.${RUN}@example.test`)).toBe(0);
  });

  test("allowlisted sign-up: email link → own password → /app, linked by auth_user_id, hardened cookies", async ({ page, context }) => {
    await signUp(page, ONE.toUpperCase());
    expect(await authUsers(ONE)).toBe(1);
    expect(await linked(ONE)).toBeNull();
    await openEmailLink(page, ONE, "signup", { press: false });
    // Supabase confirmed the address on the GET of its link, but the code is exchanged only by the POST below.
    expect(await confirmed(ONE)).toBe(true);
    expect((await authCookies(context)).every((c) => c.name.endsWith("-code-verifier"))).toBe(true);
    expect(await linked(ONE)).toBeNull();
    await page.getByRole("button", { name: "Continuar" }).click();
    await choosePassword(page, PW);
    await expect(page.getByTestId("current-user")).toHaveText(`Sesión iniciada: ${ONE} (Administrador)`);
    expect(await linked(ONE)).not.toBeNull();
    const cookies = await authCookies(context);
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.every((c) => c.httpOnly && c.secure && c.sameSite === "Lax")).toBe(true);
  });

  test("a password shorter than 12 characters is refused", async ({ page }) => {
    await requestRecovery(page, ONE);
    await openEmailLink(page, ONE, "recovery");
    await expect(page).toHaveURL(/\/set-password$/);
    await page.getByLabel("Contraseña nueva").evaluate((el) => el.removeAttribute("minlength"));
    await page.getByLabel("Contraseña nueva").fill("short-pw-1");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page).toHaveURL(/\/set-password\?error=length$/);
  });

  test("wrong password is rejected with a generic error; the right one opens /app", async ({ page }) => {
    await login(page, ONE, "not-the-password-123");
    await expect(page).toHaveURL(/\/login\?error=1$/);
    await login(page, ONE, PW);
    await expect(page.getByTestId("current-user")).toBeVisible();
  });

  test("password recovery: generic message, email link, new password works and the old one stops working", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Correo").fill(`unknown.${RUN}@example.test`);
    await page.getByRole("button", { name: "Enviar enlace" }).click();
    await expect(page.getByRole("status")).toContainText("Si el correo tiene una cuenta");
    await page.goto("/forgot-password");
    await page.getByLabel("Correo").fill(ONE);
    await page.getByRole("button", { name: "Enviar enlace" }).click();
    await expect(page.getByRole("status")).toContainText("Si el correo tiene una cuenta");
    await openEmailLink(page, ONE, "recovery");
    await choosePassword(page, `${PW}-new`);
    await expect(page.getByTestId("current-user")).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await login(page, ONE, PW);
    await expect(page).toHaveURL(/\/login\?error=1$/);
    await login(page, ONE, `${PW}-new`);
    await expect(page.getByTestId("current-user")).toBeVisible();
  });

  test("logout revokes the session: replaying the old cookies no longer opens /app", async ({ page, context }) => {
    await login(page, ONE, `${PW}-new`);
    await expect(page.getByTestId("current-user")).toBeVisible();
    const before = await context.cookies();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await context.clearCookies();
    await context.addCookies(before);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("deactivation applies on the next request; reactivation restores access", async ({ page }) => {
    await login(page, ONE, `${PW}-new`);
    await expect(page.getByTestId("current-user")).toBeVisible();
    await sql!`update public.users set active = false where email = ${ONE}`;
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
    await sql!`update public.users set active = true where email = ${ONE}`;
    await page.goto("/app");
    await expect(page.getByTestId("current-user")).toBeVisible();
  });

  test("a deactivated allowlist entry cannot sign up", async ({ page }) => {
    const email = `inactive.${RUN}@example.test`;
    await sql!`insert into public.users (id, email, role, active) values (gen_random_uuid()::text, ${email}, 'user', false) on conflict (email) do nothing`;
    await signUp(page, email);
    expect(await authUsers(email)).toBe(0);
  });

  test("pre-registration with someone else's password never reaches the CRM, and is revoked when the owner sets a password", async ({ page, browser }) => {
    test.setTimeout(120_000);
    await preRegister(TWO, "Attacker-password-99");
    const owner = await browser.newContext();
    const ownerPage = await owner.newPage();
    await ownerOpensThirdPartyLink(ownerPage, TWO);
    // Supabase now accepts the third party's password; the CRM does not.
    await login(page, TWO, "Attacker-password-99");
    expect((await authCookies(page.context())).length).toBeGreaterThan(0);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/set-password");
    await page.getByLabel("Contraseña nueva").fill("Attacker-new-password-1");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page).toHaveURL(/\/denied$/);
    expect(await linked(TWO)).toBeNull();
    // The owner recovers the account from their own browser and sets the password: linked, and the third party's
    // sessions and password stop working.
    await requestRecovery(ownerPage, TWO);
    await openEmailLink(ownerPage, TWO, "recovery");
    await choosePassword(ownerPage, PW_TWO);
    await expect(ownerPage.getByTestId("current-user")).toHaveText(`Sesión iniciada: ${TWO} (Usuario)`);
    expect(await linked(TWO)).not.toBeNull();
    await login(page, TWO, "Attacker-password-99");
    await expect(page).toHaveURL(/\/login\?error=1$/);
    await owner.close();
  });

  test("an Auth user created outside the app (admin API bypasses the hook) cannot enter", async ({ page }) => {
    test.skip(!SECRET, "needs the local secret key");
    const email = `outsider.${RUN}@example.test`;
    const res = await fetch(`${API}/auth/v1/admin/users`, {
      method: "POST",
      headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "Outsider-password-1", email_confirm: true }),
    });
    expect(res.status).toBe(200);
    await login(page, email, "Outsider-password-1");
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the proxy renews an expiring access token (jwt_expiry = 180 s) and survives concurrent tabs", async ({ page, context }) => {
    test.setTimeout(330_000);
    await login(page, ONE, `${PW}-new`);
    await expect(page.getByTestId("current-user")).toBeVisible();
    const token = async () => (await authCookies(context)).map((c) => c.value).join("");
    const first = await token();
    await page.waitForTimeout(100_000);
    await page.goto("/app");
    await expect(page.getByTestId("current-user")).toBeVisible();
    expect(await token()).not.toBe(first);
    await page.waitForTimeout(100_000);
    const tabs = await Promise.all([1, 2, 3].map(() => context.newPage()));
    await Promise.all(tabs.map((t) => t.goto("/app")));
    for (const t of tabs) await expect(t.getByTestId("current-user")).toBeVisible();
    await page.goto("/app");
    await expect(page.getByTestId("current-user")).toBeVisible();
  });

  test("auth pages expose no internals and are not indexable", async ({ request }) => {
    for (const path of ["/login", "/signup", "/forgot-password", "/denied"]) {
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      expect(res.headers()["x-powered-by"]).toBeUndefined();
      expect(res.headers()["x-robots-tag"]).toContain("noindex");
      expect(await res.text()).not.toMatch(/postgres(ql)?:\/\/|sb_secret_|service_role|SUPABASE_PUBLISHABLE_KEY|DATABASE_URL|crm_app_local_only/);
    }
    const setPassword = await request.get("/set-password", { maxRedirects: 0 });
    expect(setPassword.status()).toBe(307);
  });

  test("a forged code, an error return or a missing code is refused", async ({ page }) => {
    await page.goto("/auth/confirm?code=forged");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page).toHaveURL(/\/forgot-password\?error=link$/);
    await expect(page.getByText("El enlace caducó o se abrió en otro navegador")).toBeVisible();
    for (const query of ["", "error=access_denied&error_code=otp_expired", "code=forged&error_code=otp_expired"]) {
      await page.goto(`/auth/confirm?${query}`);
      await expect(page.getByText("El enlace no es válido, caducó o ya se usó")).toBeVisible();
      await expect(page.getByRole("button", { name: "Continuar" })).toHaveCount(0);
    }
  });

  test("a link opened in another browser opens no session and links nothing", async ({ page, browser }) => {
    await signUp(page, FOUR);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await openEmailLink(otherPage, FOUR, "signup");
    await expect(otherPage).toHaveURL(/\/forgot-password\?error=link$/);
    expect((await authCookies(other)).length).toBe(0);
    expect(await linked(FOUR)).toBeNull();
    await other.close();
  });

  test("a link exchanged more than 5 minutes after the request (flow_state_expired) leads to a new link that works", async ({ page }) => {
    await signUp(page, FIVE);
    // Supabase Auth counts the PKCE window from the request, not the click: age the flow state instead of waiting.
    await sql!`update auth.flow_state set created_at = now() - interval '6 minutes'
               where user_id = (select id from auth.users where email = ${FIVE})`;
    await openEmailLink(page, FIVE, "signup");
    await expect(page).toHaveURL(/\/forgot-password\?error=link$/);
    await expect(page.getByText("El enlace caducó o se abrió en otro navegador")).toBeVisible();
    expect(await confirmed(FIVE)).toBe(true);
    expect((await authCookies(page.context())).filter((c) => !c.name.endsWith("-code-verifier")).length).toBe(0);
    expect(await linked(FIVE)).toBeNull();
    await page.getByLabel("Correo").fill(FIVE);
    await page.getByRole("button", { name: "Enviar enlace" }).click();
    await expect(page.getByRole("status")).toContainText("Si el correo tiene una cuenta");
    await openEmailLink(page, FIVE, "recovery");
    await choosePassword(page, "Owner-five-password-1");
    await expect(page.getByTestId("current-user")).toBeVisible();
    expect(await linked(FIVE)).not.toBeNull();
  });

  test("a link already used (e.g. by a link scanner) shows the generic error and opens no session", async ({ page }) => {
    await requestRecovery(page, ONE);
    const link = await emailLink(ONE, "recovery");
    await fetch(link, { redirect: "manual" }); // the scanner's GET consumes the token at Supabase
    await page.goto(link);
    await expect(page).toHaveURL(/\/auth\/confirm\?.*error_code=otp_expired/);
    await expect(page.getByText("El enlace no es válido, caducó o ya se usó")).toBeVisible();
    expect((await authCookies(page.context())).filter((c) => !c.name.endsWith("-code-verifier")).length).toBe(0);
  });

  test("an account altered by a third party before linking (pending email change) is never linked", async ({ page, browser }) => {
    await preRegister(THREE, "Attacker-password-77");
    const owner = await browser.newContext();
    const ownerPage = await owner.newPage();
    await ownerOpensThirdPartyLink(ownerPage, THREE);
    // The third party logs in with their password and requests an email change it controls.
    const token = await fetch(`${API}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: THREE, password: "Attacker-password-77" }),
    }).then((r) => r.json());
    const change = await fetch(`${API}/auth/v1/user`, {
      method: "PUT",
      headers: { apikey: KEY, Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: `taken.${RUN}@example.test` }),
    });
    expect(change.status).toBe(200);
    await requestRecovery(ownerPage, THREE);
    await openEmailLink(ownerPage, THREE, "recovery");
    await choosePassword(ownerPage, "Owner-three-password-1");
    await expect(ownerPage).toHaveURL(/\/denied$/);
    expect(await linked(THREE)).toBeNull();
    await owner.close();
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("save a session that must survive the app restart", async ({ page, context }) => {
    await login(page, ONE, `${PW}-new`);
    await expect(page.getByTestId("current-user")).toBeVisible();
    writeFileSync(STATE, JSON.stringify(await context.storageState()));
  });
});

test.describe("after-restart", () => {
  test.skip(PHASE !== "after-restart");

  test("a session created before the restart is still valid", async ({ browser }) => {
    const context = await browser.newContext({ storageState: JSON.parse(readFileSync(STATE, "utf8")) });
    const page = await context.newPage();
    await page.goto("/app");
    await expect(page.getByTestId("current-user")).toHaveText(`Sesión iniciada: ${ONE} (Administrador)`);
    await context.close();
  });
});
