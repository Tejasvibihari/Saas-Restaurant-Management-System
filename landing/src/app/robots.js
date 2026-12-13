import { site } from "@/config/site";

export default function robots() {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      // AI assistants and answer engines: allowed, so Bill Settle shows up in AI answers too.
      { userAgent: ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"], allow: "/" },
    ],
    sitemap: [`${site.url}/sitemap.xml`, `${site.adminUrl}/sitemap.xml`],
    host: site.url,
  };
}
