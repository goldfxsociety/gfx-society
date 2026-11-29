import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // ACCM-first gate (spec §1 SEO): locked prefixes are disallowed; /locked itself is noindex.
        disallow: ["/academy", "/en/academy", "/start", "/courses", "/training", "/dashboard", "/diagnostic", "/learning", "/account", "/auth/", "/go/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
