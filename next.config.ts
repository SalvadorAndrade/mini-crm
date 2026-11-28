import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle only for the Docker image (ADR-001 portability); `next start` uses the default output.
  output: process.env.NEXT_OUTPUT_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  // forbidden() for admin pages and actions (Sprint 012, R-16): a signed-in `user` gets an HTTP 403.
  experimental: { authInterrupts: true },
  // The evaluation URL must not be indexed (D-001-3); applies to pages and API responses alike. Audit 014: no page may be
  // framed (clickjacking on admin actions), no MIME sniffing, no full URL as referrer, HTTPS only. The CSP restricts only
  // what cannot break the app (framing, <base>, plugins): scripts and styles stay as Next serves them; the Crisp link
  // opens in a new tab and nothing is embedded. Browsers ignore HSTS over plain http (local and E2E).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
