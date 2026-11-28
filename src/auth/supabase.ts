// Supabase Auth clients for server code. Only the project URL and the publishable key are used (public by design);
// the service_role key never reaches the app. Sessions are HttpOnly cookies managed by @supabase/ssr.
import { createServerClient, type CookieOptionsWithName } from "@supabase/ssr";
import { cookies } from "next/headers";

export const authCookieOptions: CookieOptionsWithName = { httpOnly: true, secure: true, sameSite: "lax", path: "/" };

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
}

export function supabaseConfig(): { url: string; key: string } {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required");
  return { url, key };
}

/**
 * Where email links (sign-up confirmation and recovery) return: `APP_URL` + /auth/confirm. Taken from configuration,
 * never from request headers. HTTPS only, except loopback in local development.
 * Supabase checks it against the project's Redirect URLs and, when it is not listed, silently uses the Site URL instead
 * (a new project's default is http://localhost:3000): the hosted project must list this exact URL
 * (docs/operations/render-evaluacion.md). On Render (`RENDER` is set by the platform) a loopback APP_URL is refused, so
 * a deployed app never sends links to localhost.
 */
export function emailLinkRedirectUrl(): string {
  let url: URL;
  try {
    url = new URL(process.env.APP_URL ?? "");
  } catch {
    throw new Error("APP_URL is required (absolute URL of the app)");
  }
  const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (loopback && process.env.RENDER) throw new Error("APP_URL must be the public origin on Render, not loopback");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) throw new Error("APP_URL must use https");
  if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) throw new Error("APP_URL must be an origin");
  return new URL("/auth/confirm", url).toString();
}

/** Per request (Workers forbid sharing I/O objects across requests). */
export async function createSupabaseServerClient() {
  const { url, key } = supabaseConfig();
  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components cannot write cookies; the proxy refreshes them on the next request.
        }
      },
    },
  });
}
