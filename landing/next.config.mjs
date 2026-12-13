/** @type {import('next').NextConfig} */

// Canonical domain. Other domains pointed at this deployment (e.g. billsettle.in) 301 here,
// so Google ranks a single site instead of splitting it across duplicates.
const CANONICAL = (process.env.NEXT_PUBLIC_SITE_URL || "https://billsettle.tech").replace(/\/+$/, "");
const ALIAS_HOSTS = ["billsettle.in", "www.billsettle.in", "www.billsettle.tech"];

const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return ALIAS_HOSTS.filter((h) => !CANONICAL.endsWith(`//${h}`)).map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: `${CANONICAL}/:path*`,
      permanent: true,
    }));
  },
};

export default nextConfig;
