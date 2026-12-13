import Logo from "./Logo";
import { site, legalPages } from "@/config/site";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/#how-it-works", label: "How it works" },
      { href: "/#setup", label: "Setup" },
      { href: "/#pricing", label: "Pricing" },
      { href: "/#faq", label: "FAQ" },
    ],
  },
  {
    title: "For owners",
    links: [
      { href: site.links.adminLogin, label: `${site.name} Admin log in` },
      { href: site.links.adminSignup, label: "Create an account" },
      { href: site.links.adminApp, label: "Admin app" },
      { href: `mailto:${site.contact.email}`, label: "Email support" },
    ],
  },
  { title: "Legal", links: legalPages },
];

async function buildYear() {
  "use cache";
  return new Date().getFullYear();
}

export default async function Footer() {
  const year = await buildYear();

  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-[300px]">
          <Logo />
          <p className="mt-4 text-[14px] leading-[22px] text-ink-2">{site.tagline}.</p>
        </div>

        {columns.map((col) => (
          <div key={col.title}>
            <h2 className="text-[13px] font-medium text-ink">{col.title}</h2>
            <ul className="mt-4 grid gap-2">
              {col.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="text-[14px] leading-[22px] text-ink-2 transition-colors duration-150 hover:text-ink">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-2 px-6 py-6 text-[13px] text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {site.name}. All rights reserved.
          </p>
          <p>
            Designed and built by{" "}
            <a
              href={site.credit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-ink-2 underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-ink"
            >
              {site.credit.name}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
