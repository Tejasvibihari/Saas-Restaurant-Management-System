import { site, legalPages } from "@/config/site";

/** Bump when the page content changes meaningfully. */
const HOME_UPDATED = "2026-12-13";
const LEGAL_UPDATED = "2026-12-08";

export default function sitemap() {
  return [
    {
      url: `${site.url}/`,
      lastModified: HOME_UPDATED,
      changeFrequency: "weekly",
      priority: 1,
      images: [`${site.url}/og-image.png`],
    },
    ...legalPages.map((p) => ({
      url: `${site.url}${p.href}`,
      lastModified: LEGAL_UPDATED,
      changeFrequency: "yearly",
      priority: p.href === "/contact" ? 0.6 : 0.3,
    })),
  ];
}
