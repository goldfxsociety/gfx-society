import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

// ACCM-first gate (spec §1 SEO): no locked route and no lesson URL. /start, /academy*, both gold-starter pages,
// /diagnostic and the anon levels/lessons loop are gone (anon can't read lessons any more). /accm + /en/accm stay
// noindex (Design, PR85), so they are not listed either.
const STATIC = ["", "/en", "/accm/transfer", "/en/accm/transfer", "/resources", "/community", "/broker", "/signup", "/privacy", "/terms", "/risk", "/disclosure"];

export default function sitemap(): MetadataRoute.Sitemap {
  return STATIC.map((p) => ({
    url: `${SITE_URL}${p}`,
    changeFrequency: "weekly",
    priority: p === "" ? 1 : 0.5,
  }));
}
