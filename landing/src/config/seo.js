import { site } from "./site";

/**
 * Metadata for an inner page: own title, description, canonical URL and social card.
 * (openGraph/twitter are replaced, not merged, by Next.js, so the image is repeated here.)
 */
export function pageMetadata({ title, description, path }) {
  const fullTitle = `${title} · ${site.name}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: site.name,
      type: "website",
      locale: "en_IN",
      images: [{ url: "/og-image.png", width: 1200, height: 630, alt: site.name }],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: ["/og-image.png"] },
  };
}
