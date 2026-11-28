import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";

// D-002-1: fonts are downloaded at build time and served from this origin (no request to Google at runtime). The
// faces are registered as "Inter" and "Outfit", the names used by the --app-font-* stacks in globals.css.
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-inter", display: "swap" });
const outfit = Outfit({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-outfit", display: "swap" });

export const metadata: Metadata = {
  title: "Mini CRM — Sales Pipeline & Customer Follow-up",
  description: "A sales pipeline and customer follow-up workspace.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${inter.variable} ${outfit.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
