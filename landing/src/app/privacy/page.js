import LegalPage, { ContactBlock } from "@/components/LegalPage";
import { site } from "@/config/site";
import { pageMetadata } from "@/config/seo";

export const metadata = pageMetadata({
  title: "Privacy policy",
  description: "What personal data Bill Settle collects from restaurants, staff and guests, why, and the choices you have.",
  path: "/privacy",
});

export default function Privacy() {
  const n = site.name;
  return (
    <LegalPage
      path="/privacy"
      title="Privacy policy"
      intro={`This policy explains what personal data ${n} collects, why, who it is shared with and the choices you have. It covers restaurant owners and their staff who use the admin, and guests who order through a restaurant's QR menu.`}
    >
      <h2>1. Who we are</h2>
      <p>
        {n} is a restaurant management service operated by {site.company.legalName} (“we”, “us”). For data about restaurant
        accounts, staff and billing, we are the data fiduciary (controller). For data about a restaurant’s guests, such as names
        and phone numbers on orders, the restaurant decides why it is collected and we process it on the restaurant’s behalf.
      </p>
      <p>
        We follow the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000 and its rules. If you
        are outside India, we apply the same protections to your data.
      </p>

      <h2>2. What we collect</h2>
      <h3>Restaurant owners and admins</h3>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Name, email address, phone number, profile photo</td>
            <td>Creating and securing your account, contacting you about it</td>
          </tr>
          <tr>
            <td>Password and 4-digit PIN (stored only as one-way hashes)</td>
            <td>Signing in</td>
          </tr>
          <tr>
            <td>Google account ID, name, email and photo, if you sign in with Google</td>
            <td>Signing in without a password</td>
          </tr>
          <tr>
            <td>One-time codes sent to your email</td>
            <td>Verifying your email and resetting a password or PIN</td>
          </tr>
          <tr>
            <td>Restaurant name, type, cuisine, city, country, logo and brand colors</td>
            <td>Setting up your account and your guest menu</td>
          </tr>
          <tr>
            <td>Branch addresses, phone numbers and map coordinates with a radius</td>
            <td>Showing branch details to guests and accepting QR orders only from inside the branch</td>
          </tr>
          <tr>
            <td>Tax ID (such as GSTIN), invoice prefix, tax and service charge settings</td>
            <td>Printing correct invoices</td>
          </tr>
          <tr>
            <td>Menu items, photos, prices, recipes, stock, purchases and expenses</td>
            <td>Running the menu, inventory and reports features</td>
          </tr>
          <tr>
            <td>Subscription plan, billing history and payment status</td>
            <td>Charging for paid plans. Card, UPI and bank details are collected by our payment processor, not by us</td>
          </tr>
          <tr>
            <td>WhatsApp Business phone number ID, account ID and access token, if you connect WhatsApp</td>
            <td>Sending the alerts you turn on</td>
          </tr>
          <tr>
            <td>Support conversations</td>
            <td>Answering your questions and improving help content</td>
          </tr>
        </tbody>
      </table>

      <h3>Staff and branch managers</h3>
      <p>
        When a restaurant adds staff, we store the name, role, branch, email or phone number, profile photo and a hashed PIN. If
        the restaurant uses the staff cash or salary features, we also store amounts paid or advanced to that person. The
        restaurant is responsible for informing its staff about this.
      </p>

      <h3>Guests ordering through a QR menu</h3>
      <ul>
        <li>
          <strong>Order details</strong>: the items, notes, table number, amounts, any coupon used and the time of the order.
        </li>
        <li>
          <strong>Name and phone number</strong>, when the restaurant asks for them, for example for takeaway orders. These appear
          in the restaurant’s customer list.
        </li>
        <li>
          <strong>Location</strong>: if the restaurant has turned on the ordering radius, your browser asks for your location when
          you place an order. We use it only to check that you are at the restaurant. It is not saved with your order.
        </li>
        <li>
          <strong>Browser storage</strong>: your cart and a session ID are kept on your device so the order survives a page
          reload. See the <a href="/cookie-policy">cookie policy</a>.
        </li>
      </ul>

      <h3>Collected automatically</h3>
      <p>
        IP address, browser and device type, pages requested, error logs and, for the admin app, a push notification token for
        your device. We use these to keep the service secure, fix problems and deliver notifications. We do not use advertising
        trackers or sell data.
      </p>

      <h2>3. How we use data</h2>
      <ul>
        <li>To provide the features you use: ordering, billing, menu, inventory, staff, reports and notifications</li>
        <li>To verify identity, prevent fraud and abuse, and keep accounts secure</li>
        <li>To process subscription payments and keep tax and accounting records</li>
        <li>To send service messages such as one-time codes, order alerts, low stock alerts and daily summaries you turn on</li>
        <li>To answer support requests</li>
        <li>To comply with law and respond to lawful requests from authorities</li>
      </ul>
      <p>We process data on the basis of your consent, the contract with you, and legitimate uses permitted by law.</p>

      <h2>4. Automated assistance</h2>
      <p>
        Some features send content to an AI model provider to do their job: reading dishes and prices from a menu photo or PDF
        you upload, writing dish descriptions, finding dish photos, and answering support questions. Only the content needed for
        that task is sent. You always review the results before they appear on your menu.
      </p>

      <h2>5. Who we share data with</h2>
      <p>We share data only with service providers that help us run {n}, under contracts that limit their use of it:</p>
      <table>
        <thead>
          <tr>
            <th>Provider type</th>
            <th>Purpose</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Cloud hosting and database</td>
            <td>Storing and serving the application and its data</td>
          </tr>
          <tr>
            <td>Razorpay</td>
            <td>Processing subscription payments</td>
          </tr>
          <tr>
            <td>Email delivery service</td>
            <td>Sending one-time codes and notifications</td>
          </tr>
          <tr>
            <td>Google</td>
            <td>Google sign-in, menu reading, dish descriptions and support answers (Gemini), dish image search</td>
          </tr>
          <tr>
            <td>Push notification service</td>
            <td>Delivering alerts to the admin app on your phone</td>
          </tr>
          <tr>
            <td>Meta (WhatsApp Business), if you connect it</td>
            <td>Delivering WhatsApp alerts to the number you choose</td>
          </tr>
        </tbody>
      </table>
      <p>
        Guest order data is shared with the restaurant the guest ordered from. We may disclose data when required by law, or to
        a buyer if {n} is sold or merged, in which case this policy continues to apply.
      </p>

      <h2>6. Where data is stored</h2>
      <p>
        Data is stored on servers that may be located in or outside India. Where data leaves India, we rely on providers that
        offer protections equal to this policy, and we follow any restrictions notified by the Government of India.
      </p>

      <h2>7. How long we keep it</h2>
      <ul>
        <li>Account and restaurant data: while the account is active, and up to 90 days after it is closed</li>
        <li>Orders and invoices: up to 8 years, as required for tax and accounting records</li>
        <li>One-time codes: minutes, until used or expired</li>
        <li>Logs: up to 180 days</li>
      </ul>

      <h2>8. Security</h2>
      <p>
        Passwords and PINs are stored as one-way hashes. Sessions use secure, HTTP-only cookies or tokens. Data is sent over
        HTTPS, access within our team is limited to those who need it, and staff in a restaurant see only what their role allows.
        No system is perfectly secure. If a breach affects your data, we will notify you and the Data Protection Board of India
        as the law requires.
      </p>

      <h2>9. Your rights</h2>
      <p>You can ask us to:</p>
      <ul>
        <li>Tell you what personal data we hold about you and how we use it</li>
        <li>Correct, complete or update it</li>
        <li>Erase it, unless we must keep it by law</li>
        <li>Withdraw consent you gave, without affecting earlier processing</li>
        <li>Nominate a person to act for you in case of death or incapacity</li>
      </ul>
      <p>
        Owners can edit most data directly in settings. Guests can contact the restaurant they ordered from, or us. Write to{" "}
        <a href={`mailto:${site.contact.privacyEmail}`}>{site.contact.privacyEmail}</a>. We reply within 30 days.
      </p>

      <h2>10. Children</h2>
      <p>
        The admin is for businesses and is not meant for anyone under 18. We do not knowingly collect data from children
        through the admin. Restaurants should not ask guests who are children for personal details.
      </p>

      <h2>11. Grievance officer</h2>
      <p>
        If you have a complaint about how your data is handled, contact our {site.company.grievanceOfficer} at{" "}
        <a href={`mailto:${site.contact.privacyEmail}`}>{site.contact.privacyEmail}</a>. We acknowledge complaints within 48
        hours and resolve them within 30 days. If you are not satisfied, you may approach the Data Protection Board of India.
      </p>

      <h2>12. Changes</h2>
      <p>
        We will post changes on this page and update the effective date. For significant changes, we will also tell account
        owners by email or in the admin before they take effect.
      </p>

      <h2>13. Contact</h2>
      <ContactBlock />
    </LegalPage>
  );
}
