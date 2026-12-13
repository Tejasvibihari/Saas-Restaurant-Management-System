import LegalPage, { ContactBlock } from "@/components/LegalPage";
import { site } from "@/config/site";
import { pageMetadata } from "@/config/seo";

export const metadata = pageMetadata({
  title: "Acceptable use policy",
  description: "What you may and may not do with Bill Settle, the restaurant management and billing software.",
  path: "/acceptable-use",
});

export default function AcceptableUse() {
  const n = site.name;
  return (
    <LegalPage
      path="/acceptable-use"
      title="Acceptable use policy"
      intro={`This policy applies to everyone who uses ${n}: owners, managers, staff and guests. It is part of the terms and conditions.`}
    >
      <h2>1. Do not use the service to</h2>
      <ul>
        <li>Sell food, drink or other items you are not licensed to sell, or anything illegal in your location</li>
        <li>Show false prices, hidden charges, or misleading veg, non-veg or allergen information</li>
        <li>Upload photos, logos or menus you do not have the right to use</li>
        <li>Collect guest or staff data you do not need, or use it for anything they were not told about</li>
        <li>Send spam or unsolicited messages through the WhatsApp, email or other notification features</li>
        <li>Place fake orders, abuse coupons, or interfere with another restaurant’s account</li>
        <li>Upload content that is abusive, hateful, obscene, or that infringes someone’s rights</li>
      </ul>

      <h2>2. Do not misuse the platform</h2>
      <ul>
        <li>Try to access accounts, branches or data that are not yours</li>
        <li>Probe, scan or test the security of the service without written permission</li>
        <li>Upload malware or send automated traffic that overloads the service</li>
        <li>Copy, scrape, resell or reverse engineer the service</li>
        <li>Share logins between people. Add each staff member as their own user</li>
      </ul>

      <h2>3. Reporting</h2>
      <p>
        If you see misuse or find a security problem, write to <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.
        We look at every report and reply to the person who sent it.
      </p>

      <h2>4. What we may do</h2>
      <p>
        Depending on how serious the misuse is, we may remove content, limit features, suspend or close the account, and
        report illegal activity to the authorities. Where possible we will warn you first and give you a chance to fix it.
      </p>

      <h2>5. Contact</h2>
      <ContactBlock />
    </LegalPage>
  );
}
