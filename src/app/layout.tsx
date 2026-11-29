import type { Metadata } from "next";
import { Syne, Inter } from "next/font/google";
import "./globals.css";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { SiteHeader } from "@/components/layout/site-header";
import { BottomNav } from "@/components/layout/bottom-nav";
import { isLinkedForNav } from "@/components/layout/bottom-nav-gate";
import { Suspense } from "react";
import { ReconsentGate } from "@/components/consent/reconsent-gate";
import { SiteAnalytics } from "@/components/analytics/site-analytics";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const syne = Syne({
  variable: "--font-heading",
  weight: ["600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_PH",
    url: "/",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: SITE_NAME, description: SITE_DESCRIPTION },
  alternates: { canonical: "/" },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const linked = await isLinkedForNav();
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${syne.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main className="flex flex-1 flex-col">{children}</main>
        <Suspense fallback={null}>
          <ReconsentGate />
        </Suspense>
        {/* Academy/Progress only for Linked users (QA PR85 P2-1). Awaited in the shell, not a Suspense boundary, so the
            streamed markup is the same byte for byte for guests, Explorers and pending users (AC6). */}
        <BottomNav linked={linked} />
        <SiteAnalytics />
      </body>
    </html>
  );
}
