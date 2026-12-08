import { Mail, ShieldCheck, LogIn, Smartphone } from "lucide-react";
import LegalPage from "@/components/LegalPage";
import { site } from "@/config/site";

export const metadata = { title: "Contact" };

const ICON = { size: 18, strokeWidth: 1.5 };

export default function Contact() {
  const rows = [
    { icon: Mail, label: "Support and sales", value: site.contact.email, href: `mailto:${site.contact.email}` },
    { icon: ShieldCheck, label: "Privacy and grievances", value: site.contact.privacyEmail, href: `mailto:${site.contact.privacyEmail}` },
    { icon: LogIn, label: "Already a customer", value: "Admin log in", href: site.links.adminLogin },
    { icon: Smartphone, label: "On your phone", value: "Get the admin app", href: site.links.adminApp },
  ];

  return (
    <LegalPage
      path="/contact"
      title="Contact"
      intro={`Questions about ${site.name}, your account or a bill? Write to us and we will get back to you.`}
    >
      <ul className="!mt-8 !grid !list-none !gap-0 !p-0 border-t border-line">
        {rows.map(({ icon: Icon, label, value, href }) => (
          <li key={label} className="grid grid-cols-[18px_1fr] items-start gap-3 border-b border-line py-5">
            <Icon {...ICON} className="mt-[3px] text-ink-3" aria-hidden="true" />
            <div>
              <p className="!text-[13px] !leading-5 text-ink-3">{label}</p>
              <a href={href} className="!text-ink !no-underline text-[16px] font-medium hover:!text-leaf">
                {value}
              </a>
            </div>
          </li>
        ))}
      </ul>

      <h2>Business details</h2>
      <p>
        {site.name} is operated by {site.company.legalName}, {site.contact.address}.
        {site.contact.phone && ` Phone: ${site.contact.phone}.`}
      </p>
    </LegalPage>
  );
}
