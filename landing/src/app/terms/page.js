import LegalPage, { ContactBlock } from "@/components/LegalPage";
import { site } from "@/config/site";
import { pageMetadata } from "@/config/seo";

export const metadata = pageMetadata({
  title: "Terms and conditions",
  description: "The terms for using Bill Settle, the restaurant management, billing and invoicing software.",
  path: "/terms",
});

export default function Terms() {
  const n = site.name;
  const op = site.company.legalName;
  return (
    <LegalPage
      path="/terms"
      title="Terms and conditions"
      intro={`These terms are an agreement between you and ${op} for the use of ${n}: the website, the web admin, the admin app and the guest QR menu. By creating an account or using the service you accept them. If you accept on behalf of a business, you confirm you are authorised to bind it.`}
    >
      <h2>1. Definitions</h2>
      <ul>
        <li>
          <strong>Service</strong>: {n} and everything it includes, as described on this website.
        </li>
        <li>
          <strong>Customer</strong> or <strong>you</strong>: the restaurant, café, bakery, cloud kitchen or other business
          that holds an account, and the person who created it.
        </li>
        <li>
          <strong>Users</strong>: owners, managers and staff that you give access to your account.
        </li>
        <li>
          <strong>Guests</strong>: people who view your menu or place orders through your QR codes.
        </li>
        <li>
          <strong>Your data</strong>: everything you or your users and guests put into the service, such as menus, orders,
          stock and staff records.
        </li>
      </ul>

      <h2>2. Your account</h2>
      <ul>
        <li>You must be at least 18 and give accurate details, including a working email address.</li>
        <li>Keep your password, PIN and one-time codes private. You are responsible for activity under your account and your users’ accounts.</li>
        <li>Tell us right away at <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a> if you suspect unauthorised access.</li>
        <li>You decide which users can access what. Remove access for people who leave your business.</li>
      </ul>

      <h2>3. Plans, trials and payment</h2>
      <ul>
        <li>The Free plan is free with the limits shown on the pricing section. Paid plans are billed monthly or yearly in advance, in Indian rupees.</li>
        <li>Paid plans may start with a free trial. At the end of the trial you need to choose a plan to keep paid features, otherwise the account moves to the Free plan.</li>
        <li>Prices are exclusive of GST and other applicable taxes, which are added to your invoice.</li>
        <li>Payments are processed by Razorpay. Its terms apply to the payment itself.</li>
        <li>If a payment fails, we may limit paid features until it is settled. We will tell you before doing so.</li>
        <li>We may change prices with at least 30 days’ notice. The new price applies from your next billing period.</li>
        <li>Refunds are covered by the <a href="/refund-policy">cancellation and refund policy</a>.</li>
      </ul>

      <h2>4. Your responsibilities as a food business</h2>
      <p>
        {n} is software. You remain fully responsible for your business, including:
      </p>
      <ul>
        <li>The accuracy of menus, prices, taxes, allergen and veg or non-veg information shown to guests</li>
        <li>Food safety, licences (such as FSSAI) and tax registrations, and the invoices you issue</li>
        <li>Fulfilling orders, handling guest complaints, refunds to guests and payment disputes with guests</li>
        <li>Informing guests and staff about the data you collect through the service, and having a lawful reason to collect it</li>
        <li>Content you upload, including photos and logos, which you must own or have permission to use</li>
      </ul>
      <p>
        Reports, cost and margin figures, stock levels and tax calculations are tools to help you. Check them before relying on
        them for filings or business decisions.
      </p>

      <h2>5. Acceptable use</h2>
      <p>
        You agree to follow the <a href="/acceptable-use">acceptable use policy</a>. We may suspend access that breaks it or
        that puts the service, other customers or guests at risk.
      </p>

      <h2>6. Your data</h2>
      <ul>
        <li>You own your data. You give us permission to host, process and display it only to provide and improve the service for you.</li>
        <li>We handle personal data as described in the <a href="/privacy">privacy policy</a>.</li>
        <li>You can export your data on plans that include data export, or ask us for a copy at any time while your account is active.</li>
        <li>After an account is closed we keep data for up to 90 days so you can return, then delete it, except records we must keep by law.</li>
      </ul>

      <h2>7. Our intellectual property</h2>
      <p>
        The service, its software, design, the {n} name and logo belong to {op} or its licensors. You get a limited,
        non-exclusive, non-transferable right to use the service during your subscription. You may not copy, resell, reverse
        engineer or build a competing product from it. Feedback you send may be used to improve the service without obligation to you.
      </p>

      <h2>8. Third-party services</h2>
      <p>
        Some features connect to services we do not control, such as Google sign-in, WhatsApp Business, payment gateways and
        AI model providers. Their terms apply to your use of them and we are not responsible for their availability.
      </p>

      <h2>9. Availability and changes</h2>
      <p>
        We work to keep {n} available at all times but do not guarantee uninterrupted service. Planned maintenance will be
        announced in advance where possible. We may add, change or remove features. If we remove a major paid feature you rely
        on, you may cancel and receive a prorated refund for the unused period.
      </p>

      <h2>10. Disclaimers</h2>
      <p>
        The service is provided “as is” and “as available”. To the extent the law allows, we disclaim implied warranties of
        merchantability, fitness for a particular purpose and non-infringement.
      </p>

      <h2>11. Limitation of liability</h2>
      <p>
        To the extent the law allows, we are not liable for indirect, incidental or consequential losses, including lost
        profits, lost sales or lost data. Our total liability for any claim is limited to the amount you paid us in the 12
        months before the claim, or ₹5,000 if you are on the Free plan.
      </p>

      <h2>12. Indemnity</h2>
      <p>
        You agree to compensate us for claims by third parties, including guests, staff and authorities, that arise from your
        business, your content or your breach of these terms.
      </p>

      <h2>13. Suspension and termination</h2>
      <ul>
        <li>You can close your account at any time from settings or by writing to us.</li>
        <li>We may suspend or close an account for serious or repeated breach of these terms, non-payment, or where required by law. Where possible we give notice and a chance to fix the problem first.</li>
        <li>Sections on data, intellectual property, liability, indemnity and governing law continue after termination.</li>
      </ul>

      <h2>14. Governing law and disputes</h2>
      <p>
        These terms are governed by the laws of India. We will first try to resolve any dispute informally. If that fails
        within 30 days, the courts at {site.company.jurisdiction} have exclusive jurisdiction.
      </p>

      <h2>15. Changes to these terms</h2>
      <p>
        We may update these terms. We will post the new version here and notify account owners of material changes at least 15
        days before they take effect. Continuing to use the service after that means you accept the new terms.
      </p>

      <h2>16. Contact</h2>
      <ContactBlock />
    </LegalPage>
  );
}
