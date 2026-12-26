import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Brand fonts are bundled with the app (no build-time or runtime calls to Google Fonts). Both are SIL OFL licensed.
const inter = localFont({ src: "./fonts/Inter-Variable.woff2", weight: "100 900", variable: "--font-inter", display: "swap" });
const montserrat = localFont({ src: "./fonts/Montserrat-Variable.woff2", weight: "100 900", variable: "--font-montserrat", display: "swap" });
// Sora is NAIJAMOVE's heading font (its brand identity); venture portals pick their fonts from the company record.
const sora = localFont({ src: "./fonts/Sora-Variable.woff2", weight: "100 800", variable: "--font-sora", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "DECHIPHER OS", template: "%s · DECHIPHER OS" },
  description: "One company. One operating system. Complete operational visibility.",
  // Browser auto-translate rewrites the page behind React's back and crashes forms (seen on Samsung Internet)
  other: { google: "notranslate" },
  applicationName: "DECHIPHER OS",
  // Installed on a phone, the app opens full screen with the company logo as its icon
  appleWebApp: { capable: true, title: "Dechipher", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#12225D" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" translate="no" className={`${inter.variable} ${montserrat.variable} ${sora.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
