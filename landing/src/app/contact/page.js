import { Mail, ShieldCheck, LogIn, Smartphone } from "lucide-react";
import LegalPage from "@/components/LegalPage";
import { site } from "@/config/site";
import { pageMetadata } from "@/config/seo";

export const metadata = pageMetadata({
  title: "Contact",
  description: "Contact Bill Settle for sales, support, billing questions, admin login help or account and data deletion.",
  path: "/contact",
});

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

      <h2>Account &amp; Data Deletion ({site.name})</h2>
      <p>
        If you use the {site.name} web portal or Android app (developed by{" "}
        {site.company.legalName}) and would like to delete your account and
        associated data, please follow these steps:
      </p>
      <ol>
        <li>
          Send an email from your registered email address to{" "}
          <a href={`mailto:${site.contact.privacyEmail}?subject=Account%20Deletion%20Request`}>
            {site.contact.privacyEmail}
          </a>{" "}
          (or{" "}
          <a href={`mailto:${site.contact.email}?subject=Account%20Deletion%20Request`}>
            {site.contact.email}
          </a>
          ) with the subject <strong>Account Deletion Request</strong>.
        </li>
        <li>
          Include your registered restaurant name, email address, or mobile
          number so we can verify account ownership.
        </li>
        <li>
          We process verified deletion requests within <strong>7 business days</strong> and confirm once completed.
        </li>
      </ol>
      <p>
        <strong>Data deleted:</strong> Your owner/staff profile, login
        credentials, device push tokens, menu catalog, table configurations, and
        support chat history are permanently deleted.{" "}
        <strong>Data retained:</strong> Billing and tax invoice records required
        for statutory compliance or fraud prevention may be retained for up to{" "}
        <strong>30 days</strong> (or the minimum period required by applicable
        law) before permanent removal.
      </p>

      <h2>Business details</h2>
      <p>
        {site.name} is operated by {site.company.legalName}, {site.contact.address}.
        {site.contact.phone && ` Phone: ${site.contact.phone}.`}
      </p>
    </LegalPage>
  );
}
