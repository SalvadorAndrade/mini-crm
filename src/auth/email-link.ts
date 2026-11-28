// Email links that Supabase returned to the Site URL root instead of /auth/confirm (see emailLinkRedirectUrl).

type Params = Record<string, string | string[] | undefined>;

/**
 * The internal /auth/confirm URL carrying only the PKCE `code` or the `error_code` of a misrouted email link, or null
 * when the request is a plain visit. Nothing else from the query is passed on, and the target is always this path.
 */
export function emailLinkForward(params: Params): string | null {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const code = one("code");
  const errorCode = one("error_code");
  if (!code && !errorCode) return null;
  const query = new URLSearchParams();
  if (code) query.set("code", code);
  if (errorCode) query.set("error_code", errorCode);
  return `/auth/confirm?${query}`;
}
