import LegalPage, { ContactBlock } from "@/components/LegalPage";
import { site } from "@/config/site";
import { pageMetadata } from "@/config/seo";

export const metadata = pageMetadata({
  title: "Cancellation and refund policy",
  description: "How to cancel a Bill Settle subscription and when refunds apply for the restaurant billing software plans.",
  path: "/refund-policy",
});

export default function Refunds() {
  const n = site.name;
  return (
    <LegalPage
      path="/refund-policy"
      title="Cancellation and refund policy"
      intro={`This policy covers subscription payments made to ${site.company.legalName} for ${n} plans. It does not cover payments guests make to a restaurant for food. Those are between the guest and the restaurant.`}
    >
      <h2>1. Free plan and trials</h2>
      <p>
        The Free plan costs nothing and can be used as long as you like. Paid plans may start with a free trial, so you can try
        the paid features before you pay.
      </p>

      <h2>2. Cancelling a subscription</h2>
      <ul>
        <li>You can cancel at any time from billing in settings, or by writing to <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.</li>
        <li>Cancellation stops the next renewal. Paid features stay available until the end of the period you have paid for, after which the account moves to the Free plan.</li>
        <li>Your data is not deleted when you cancel a plan. To delete it, close the account.</li>
      </ul>

      <h2>3. Refunds</h2>
      <ul>
        <li>
          <strong>Monthly plans</strong>: if you write to us within 7 days of your first paid charge, we refund it in full. Later
          monthly charges are not refunded, but you keep access until the end of that month.
        </li>
        <li>
          <strong>Yearly plans</strong>: if you write to us within 14 days of the charge, we refund it in full. After that, we
          refund the unused full months, minus any discount the yearly price gave you.
        </li>
        <li>
          <strong>Charged twice or charged in error</strong>: we refund the extra amount in full as soon as we confirm it.
        </li>
        <li>
          <strong>Service problems</strong>: if {n} is unavailable for a long period because of a fault on our side, write to us
          and we will credit or refund the affected time.
        </li>
      </ul>
      <p>
        Refunds are not given for accounts suspended for breaking the <a href="/terms">terms</a> or the{" "}
        <a href="/acceptable-use">acceptable use policy</a>.
      </p>

      <h2>4. How refunds are paid</h2>
      <p>
        Approved refunds are sent to the original payment method through Razorpay within 5 to 7 working days of approval. Your
        bank may take a few more days to show the amount. GST is refunded along with the amount it was charged on.
      </p>

      <h2>5. Plan changes</h2>
      <p>
        Upgrading takes effect immediately and you pay the difference for the rest of the billing period. Downgrading takes
        effect at the next renewal. If your usage is above the limits of the smaller plan, such as the number of branches or
        menu items, you will need to reduce it first.
      </p>

      <h2>6. Delivery of the service</h2>
      <p>
        {n} is delivered online. Your plan is active as soon as the payment is confirmed. Nothing is shipped physically.
      </p>

      <h2>7. Contact</h2>
      <p>Include your registered email address and the payment ID from your invoice when you write to us.</p>
      <ContactBlock />
    </LegalPage>
  );
}
