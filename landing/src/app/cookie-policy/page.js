import LegalPage, { ContactBlock } from "@/components/LegalPage";
import { site } from "@/config/site";
import { pageMetadata } from "@/config/seo";

export const metadata = pageMetadata({
  title: "Cookie policy",
  description: "How Bill Settle uses cookies and local storage on its website, admin dashboard and QR menus.",
  path: "/cookie-policy",
});

export default function Cookies() {
  const n = site.name;
  return (
    <LegalPage
      path="/cookie-policy"
      title="Cookie policy"
      intro={`${n} uses a small number of cookies and browser storage entries, all needed for the service to work. We do not use advertising or cross-site tracking cookies.`}
    >
      <h2>1. What we use</h2>
      <table>
        <thead>
          <tr>
            <th>Where</th>
            <th>What it stores</th>
            <th>Why</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Web admin</td>
            <td>Sign-in session cookie (HTTP-only, secure)</td>
            <td>Keeps you signed in and protects your account</td>
            <td>Until you sign out or the session expires</td>
          </tr>
          <tr>
            <td>Web admin</td>
            <td>Sign-in token and display preferences in local storage</td>
            <td>Keeps you signed in across tabs, remembers sidebar and theme choices</td>
            <td>Until you sign out or clear browser data</td>
          </tr>
          <tr>
            <td>Guest QR menu</td>
            <td>Cart contents and an order session ID in local storage</td>
            <td>Keeps your cart and order status if the page reloads</td>
            <td>Until the order is finished or you clear browser data</td>
          </tr>
          <tr>
            <td>Sign in with Google</td>
            <td>Cookies set by Google during sign-in</td>
            <td>Signing you in with your Google account</td>
            <td>Set by Google</td>
          </tr>
          <tr>
            <td>Checkout</td>
            <td>Cookies set by Razorpay during payment</td>
            <td>Processing and securing subscription payments</td>
            <td>Set by Razorpay</td>
          </tr>
        </tbody>
      </table>
      <p>This website itself does not set cookies.</p>

      <h2>2. Your choices</h2>
      <p>
        You can block or delete cookies and local storage in your browser settings. If you block them, you will not be able to
        sign in to the admin or keep a cart on the guest menu.
      </p>

      <h2>3. Changes</h2>
      <p>
        If we add analytics or any cookie that is not strictly needed, we will update this page and ask for your consent first.
      </p>

      <h2>4. Contact</h2>
      <ContactBlock />
    </LegalPage>
  );
}
