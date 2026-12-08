import Header from "./Header";
import Footer from "./Footer";
import { site, legalPages } from "@/config/site";

export default function LegalPage({ title, intro, path, children }) {
  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-[1200px] gap-12 px-6 pb-24 pt-16 lg:grid-cols-[220px_minmax(0,720px)] lg:gap-20 lg:pt-24">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-[13px] font-medium text-ink">Legal</p>
          <ul className="mt-3 grid gap-1">
            {legalPages.map((p) => {
              const active = p.href === path;
              return (
                <li key={p.href}>
                  <a
                    href={p.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-9 items-center rounded-[8px] px-3 text-[14px] transition-colors duration-150 ${active ? "bg-raised font-medium text-ink" : "text-ink-2 hover:bg-raised/60 hover:text-ink"}`}
                  >
                    {p.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </aside>

        <article>
          <h1 className="text-[36px] font-medium leading-[1.12] tracking-[-0.02em] sm:text-[44px]">{title}</h1>
          <p className="mt-4 font-mono text-[12px] text-ink-3">Effective {site.legal.effectiveDate}</p>
          {intro && <p className="mt-8 text-[17px] leading-[28px] text-ink-2">{intro}</p>}
          <div className="prose-legal mt-4">{children}</div>
        </article>
      </main>
      <Footer />
    </>
  );
}

export function ContactBlock() {
  return (
    <ul>
      <li>
        Email: <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a>
      </li>
      <li>
        Privacy and data requests: <a href={`mailto:${site.contact.privacyEmail}`}>{site.contact.privacyEmail}</a>
      </li>
      {site.contact.phone && <li>Phone: {site.contact.phone}</li>}
      <li>Address: {site.contact.address}</li>
    </ul>
  );
}
