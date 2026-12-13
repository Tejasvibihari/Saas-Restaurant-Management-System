/**
 * Per-route SEO for the admin SPA.
 *
 * Only the public pages (/login, /signup) are meant to be found in search.
 * Every signed-in page gets `noindex` so private dashboards never show up in Google.
 * index.html carries the default tags; this keeps them in sync as the route changes.
 */

// The one public address search engines should index. When admin.billsettle.in is added later,
// redirect it to this domain (301) instead of changing this, so ranking stays on one URL.
const ORIGIN = (import.meta.env.VITE_SEO_CANONICAL_URL || "https://admin.billsettle.tech").replace(/\/+$/, "");

const PUBLIC_PAGES = {
  "/login": {
    title: "Bill Settle Admin – Login to Your Restaurant Management & Billing Dashboard",
    description:
      "Log in to Bill Settle Admin, the dashboard of the Bill Settle restaurant management and billing software. Manage orders, billing and invoices, menu, tables, inventory, staff and reports.",
  },
  "/signup": {
    title: "Sign Up for Bill Settle – Free Restaurant Billing & Management Software",
    description:
      "Create your free Bill Settle account. Set up your restaurant or café with QR ordering, billing and invoicing, menu, inventory and reports in about 10 minutes.",
  },
};

function setMeta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applySeo(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const page = PUBLIC_PAGES[path];

  if (!page) {
    setMeta("name", "robots", "noindex, nofollow");
    return;
  }

  const url = `${ORIGIN}${path}`;
  document.title = page.title;
  setMeta("name", "robots", "index, follow, max-image-preview:large");
  setMeta("name", "description", page.description);
  setMeta("property", "og:title", page.title);
  setMeta("property", "og:description", page.description);
  setMeta("property", "og:url", url);
  setMeta("name", "twitter:title", page.title);
  setMeta("name", "twitter:description", page.description);
  setCanonical(url);
}
