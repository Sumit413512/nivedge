import type { Metadata, Viewport } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { publicMarketBoundary } from "@/modules/market-data/public-market-boundary";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Nivedge", template: "%s · Nivedge" },
  description: publicMarketBoundary.metadataDescription,
  icons: { icon: "/nivedge-mark.jpg" },
  robots: { index: false, follow: false }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: "#5e0195"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const publicAuthEnabled = process.env.NIVEDGE_CUSTOMER_AUTH_ENABLED === "true";
  const protectedAcceptanceEnabled =
    process.env.NIVEDGE_CUSTOMER_AUTH_ACCEPTANCE_ENABLED === "true";

  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <SiteHeader
          customerAuthEnabled={publicAuthEnabled || protectedAcceptanceEnabled}
          customerRegistrationEnabled={publicAuthEnabled}
        />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
