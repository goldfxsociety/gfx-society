import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

// ACCM-first gate (spec §1 SEO): no locked route and no lesson URL. /start, /academy*, both gold-starter pages,
// /diagnostic and the anon levels/lessons loop are gone (anon can't read lessons any more); /accm + /en/accm added.
const STATIC = ["", "/accm", "/en/accm", "/resources", "/community", "/broker", "/signup", "/privacy", "/terms", "/risk", "/disclosure"];

export default function sitemap(): MetadataRoute.Sitemap {
  return STATIC.map((p) => ({
    url: `${SITE_URL}${p}`,
    changeFrequency: "weekly",
    priority: p === "" ? 1 : p === "/accm" || p === "/en/accm" ? 0.9 : 0.5,
  }));
}
