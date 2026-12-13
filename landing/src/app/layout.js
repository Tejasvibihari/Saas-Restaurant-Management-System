import { Instrument_Sans, IBM_Plex_Mono } from "next/font/google";
import { site, plans } from "@/config/site";
import "./globals.css";

const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const homeTitle = `${site.name} – Restaurant Management System & Billing Software`;
const ogImage = { url: "/og-image.png", width: 1200, height: 630, alt: `${site.name} – restaurant management and billing software` };

export const metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: homeTitle,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  keywords: site.keywords,
  applicationName: site.name,
  authors: [{ name: site.company.legalName, url: site.credit.url }],
  creator: site.company.legalName,
  publisher: site.name,
  category: "Business software",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.png", type: "image/png", sizes: "48x48" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: homeTitle,
    description: site.description,
    url: "/",
    siteName: site.name,
    type: "website",
    locale: "en_IN",
    images: [ogImage],
  },
  twitter: {
    card: "summary_large_image",
    title: homeTitle,
    description: site.description,
    images: [ogImage.url],
  },
  // Paste the codes from Google Search Console / Bing Webmaster Tools into .env to verify ownership.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : undefined,
  },
};

export const viewport = {
  themeColor: "#f7f4ee",
};

/** Site-wide structured data: who we are, the website and the software product. */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${site.url}/#organization`,
      name: site.name,
      alternateName: ["BillSettle", "Bill Settle App"],
      url: `${site.url}/`,
      logo: { "@type": "ImageObject", url: `${site.url}/icon-512.png`, width: 512, height: 512 },
      email: site.contact.email,
      parentOrganization: { "@type": "Organization", name: site.company.legalName, url: site.credit.url },
      contactPoint: [{ "@type": "ContactPoint", contactType: "customer support", email: site.contact.email, areaServed: "IN", availableLanguage: ["en", "hi"] }],
    },
    {
      "@type": "WebSite",
      "@id": `${site.url}/#website`,
      name: site.name,
      alternateName: "BillSettle",
      url: `${site.url}/`,
      inLanguage: "en-IN",
      publisher: { "@id": `${site.url}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${site.url}/#software`,
      name: site.name,
      alternateName: ["Bill Settle restaurant management system", "Bill Settle billing software"],
      description: site.description,
      url: `${site.url}/`,
      image: `${site.url}/og-image.png`,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Restaurant management, billing and invoicing software",
      operatingSystem: "Web, Android",
      keywords: site.keywords.join(", "),
      featureList: [
        "QR code table ordering",
        "Restaurant billing and GST invoicing",
        "Bill settlement and split bills",
        "Kitchen order tickets and live order board",
        "Menu management with variants and add-ons",
        "Inventory and recipe costing",
        "Staff roles and PIN login",
        "Multi-branch reports",
      ],
      offers: plans.map((p) => ({
        "@type": "Offer",
        name: `${p.name} plan`,
        price: String(p.price),
        priceCurrency: "INR",
        description: p.summary,
        url: `${site.url}/#pricing`,
      })),
      publisher: { "@id": `${site.url}/#organization` },
      potentialAction: { "@type": "UseAction", name: "Bill Settle Admin log in", target: site.links.adminLogin },
    },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${instrument.variable} ${plexMono.variable} antialiased`}>
      <body className="min-h-dvh">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        {children}
      </body>
    </html>
  );
}
