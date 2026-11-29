import type { Metadata } from "next";

/** ACCM-first gate (spec §1 SEO): every /academy route is Linked-only and noindex (non-Linked get the /locked card). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
