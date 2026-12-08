import { site, legalPages } from "@/config/site";

export default function sitemap() {
  return [
    { url: site.url, changeFrequency: "monthly", priority: 1 },
    ...legalPages.map((p) => ({ url: `${site.url}${p.href}`, changeFrequency: "yearly", priority: 0.3 })),
  ];
}
