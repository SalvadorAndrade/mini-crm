// Session refresh only (not an authorization barrier: every protected resource checks access server-side).
// Renews an expired Supabase access token with the refresh token and writes the rotated cookies to the response.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authCookieOptions, isSupabaseConfigured, supabaseConfig } from "@/auth/supabase";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  // Without Supabase settings there is no session to renew; protected pages still fail closed in requireUser().
  if (!isSupabaseConfigured()) return response;
  const { url, key } = supabaseConfig();
  const supabase = createServerClient(url, key, {
    cookieOptions: authCookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        // @supabase/ssr sends no-store cache headers with refreshed cookies, so no cache can replay a session.
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Webhooks authenticate the sender, not a browser session: no Supabase round trip for them.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health|api/webhooks).*)"],
};
