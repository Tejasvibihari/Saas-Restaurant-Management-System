import {
  Utensils,
  Coffee,
  CakeSlice,
  CookingPot,
  QrCode,
  MapPin,
  ShoppingBag,
  LayoutGrid,
  Receipt,
  BellRing,
  BookOpen,
  FileImage,
  Users,
  Building2,
  TicketPercent,
  Contact,
  ChartLine,
  Palette,
  MessageCircle,
  Smartphone,
  Package,
  Scale,
  ClipboardList,
  Wallet,
  Check,
  ArrowRight,
  Plus,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Button from "@/components/Button";
import { HeroPreview, QrTent, DishCost, PhoneAlerts } from "@/components/Visuals";
import { site, plans } from "@/config/site";

const ICON = { size: 18, strokeWidth: 1.5 };

/* ───────────────────────── Content ───────────────────────── */

const businessTypes = [
  { icon: Utensils, label: "Restaurants", note: "Dine-in and takeaway" },
  { icon: Coffee, label: "Cafés", note: "Coffee, snacks and bakes" },
  { icon: CakeSlice, label: "Bakeries", note: "Breads, cakes and pastries" },
  { icon: CookingPot, label: "Cloud kitchens", note: "Takeaway and delivery only" },
];

const qrPoints = [
  { icon: QrCode, title: "A QR code on every table", body: "Print a code per table. Guests open the menu in their browser, add notes like less spicy, and place the order themselves." },
  { icon: MapPin, title: "Orders only from inside", body: "Set a radius around each branch. Orders from outside it are refused, so nobody orders to Table 7 from home." },
  { icon: ShoppingBag, title: "Takeaway from the same menu", body: "A separate takeaway QR for the counter or the window, with the guest's name on the ticket." },
  { icon: LayoutGrid, title: "Table status at a glance", body: "See which tables are free, ordering or waiting for the bill, live, for each branch." },
];

const stockPoints = [
  { icon: Package, title: "Stock that deducts itself", body: "Link each dish to its ingredients once. Every order takes the exact quantities out of stock." },
  { icon: Scale, title: "Cost and margin per plate", body: "See what a dish costs you to make and what you keep, as ingredient prices change." },
  { icon: ClipboardList, title: "Stock counts and shopping lists", body: "Count shelves at closing, correct the difference, and get a list of what is running low." },
  { icon: Wallet, title: "Expenses, staff cash and salaries", body: "Record purchases, cash given to staff and monthly salaries next to the stock they relate to." },
];

const moreFeatures = [
  { icon: Receipt, title: "Billing, invoices and bill settlement", body: "A counter screen for walk-ins and phone orders. GST tax invoices with service charge and discounts, split bills, and quick bill settlement, printed on any thermal printer." },
  { icon: BellRing, title: "Live orders with sound", body: "New orders ring on the board and move from new to preparing to ready. Accept them by hand or automatically." },
  { icon: BookOpen, title: "Menu, variants and add-ons", body: "Categories, half and full portions, add-ons, combos and offers, veg and non-veg marks, and prices per branch." },
  { icon: FileImage, title: "Import your menu from a photo", body: "Upload a photo or PDF of your printed menu. Dishes, prices and categories are read for you, with photos suggested for each dish." },
  { icon: Building2, title: "Branches and managers", body: "Add branches, give each one a manager, and choose a shared menu or a separate one per location." },
  { icon: Users, title: "Staff with roles and PINs", body: "Waiters, cashiers and kitchen staff log in with a short PIN and see only what their role allows." },
  { icon: TicketPercent, title: "Coupons and discounts", body: "Create coupon codes with limits and validity, or apply a flat or percentage discount at the counter." },
  { icon: Contact, title: "Customer list", body: "Names and phone numbers from orders build a list of your regulars and what they order." },
  { icon: ChartLine, title: "Dashboard and reports", body: "Sales by day, branch, dish and payment method, with a daily summary sent to you at closing." },
  { icon: MessageCircle, title: "Email, push and WhatsApp alerts", body: "Choose which events reach you: new and cancelled orders, low stock, staff and security alerts." },
  { icon: Palette, title: "Your colors on the guest menu", body: "Pick a theme for your cuisine or your own color, add your logo, and set a welcome screen per branch." },
  { icon: Smartphone, title: "Admin app for your phone", body: "Watch orders, stock and sales from anywhere, and get notified the moment something needs you." },
];

const flow = [
  { no: "01", title: "The guest scans and orders", body: "At the table or the takeaway counter. The menu shows your dishes, photos, prices and what is available right now." },
  { no: "02", title: "The kitchen gets the ticket", body: "The order rings on the live board with table, items and notes. Staff move it to preparing and then to ready." },
  { no: "03", title: "The bill prints, stock updates", body: "Close the order with tax and discounts applied. Ingredients come out of stock and the sale shows up in your reports." },
];

const setupSteps = [
  { step: "Account", note: "Email with a one-time code, or Google", min: 1 },
  { step: "Restaurant", note: "Name, type, cuisine and city", min: 1 },
  { step: "First branch", note: "Address, phone and order settings", min: 2 },
  { step: "Manager", note: "Run it yourself or invite a manager", min: 1 },
  { step: "Menu", note: "Import from a photo or start from a template", min: 3 },
  { step: "Theme", note: "Colors and logo for the guest menu", min: 1 },
  { step: "Tables and QR codes", note: "Add tables and print their codes", min: 1 },
];

const faqs = [
  { q: `What is ${site.name}?`, a: `${site.name} is restaurant management and billing software for restaurants, cafés, bakeries and cloud kitchens. It handles QR table ordering, billing and invoicing, kitchen tickets, the menu, inventory, staff and reports in one account.` },
  { q: `Is ${site.name} billing and invoicing software?`, a: `Yes. ${site.name} creates GST tax invoices with tax, service charge and discounts, splits and settles bills, prints receipts on a thermal printer and keeps every invoice in your reports, so it works as your restaurant billing and invoice management software.` },
  { q: `Where do I log in to the ${site.name} admin?`, a: `The ${site.name} Admin dashboard is at ${site.adminUrl.replace(/^https?:\/\//, "")}. Owners and managers log in there or in the admin app with the same account. Staff can sign in with a short PIN.` },
  { q: "Do my guests need to install an app?", a: "No. They scan the QR code on the table and the menu opens in their phone's browser. Only you and your staff use the admin." },
  { q: "What hardware do I need?", a: "Any phone, tablet or computer with a modern browser. Invoices and kitchen tickets print from the browser, so a regular thermal receipt printer works." },
  { q: "Can I bring my existing menu?", a: "Yes. Upload a photo or a PDF of your printed menu during setup. You review the dishes and prices that were read before they go live." },
  { q: "Does it work for more than one branch?", a: "Yes. Each branch has its own tables, staff, stock and manager. You can share one menu across branches or keep separate ones, and see reports for each branch or all together." },
  { q: "Can I start for free?", a: "Yes. The Free plan covers one outlet with dine-in, takeaway and the QR menu. Paid plans start with a 14-day trial and you can change or cancel your plan from settings." },
  { q: "Who owns my restaurant's data?", a: `You do. ${site.name} processes it only to run the service for you, and you can export it on plans with data export. The privacy policy explains what we collect and why.` },
];

/* ───────────────────────── Bits ───────────────────────── */

function SectionHead({ id, kicker, title, body, align = "left" }) {
  return (
    <div className={align === "center" ? "mx-auto max-w-[640px] text-center" : "max-w-[640px]"}>
      {kicker && <p className="font-mono text-[12px] text-ink-3">{kicker}</p>}
      <h2 id={id} className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] sm:text-[40px]">
        {title}
      </h2>
      {body && <p className="mt-4 text-[17px] leading-[28px] text-ink-2">{body}</p>}
    </div>
  );
}

function PointList({ items }) {
  return (
    <ul className="mt-10 grid gap-6 sm:grid-cols-2">
      {items.map(({ icon: Icon, title, body }) => (
        <li key={title} className="grid grid-cols-[18px_1fr] gap-x-3">
          <Icon {...ICON} className="mt-[3px] text-ink-3" aria-hidden="true" />
          <div>
            <h3 className="text-[15px] font-medium leading-6">{title}</h3>
            <p className="mt-1 text-[14px] leading-[22px] text-ink-2">{body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export default function Home() {
  const totalMinutes = setupSteps.reduce((a, s) => a + s.min, 0);

  return (
    <>
      <Header />

      <main>
        {/* Hero */}
        <section className="overflow-hidden">
          <div className="mx-auto grid max-w-[1200px] items-center gap-16 px-6 pb-24 pt-16 lg:min-h-[calc(100dvh-64px)] lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:gap-12 lg:py-16">
            <div className="rise">
              <p className="font-mono text-[12px] text-ink-3">Restaurant management system and billing software</p>
              <h1 className="mt-3 text-[40px] font-medium leading-[1.06] tracking-[-0.03em] sm:text-[56px] lg:text-[64px]">
                From the first QR scan to the settled bill
              </h1>
              <p className="mt-6 max-w-[34rem] text-[18px] leading-[30px] text-ink-2">
                Guests order from the QR code on their table, the kitchen gets the ticket, stock updates itself and the invoice prints. {site.name} keeps the floor, the kitchen, billing and the books in one place, across every branch.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Button href={site.links.adminSignup}>
                  Set up your restaurant
                  <ArrowRight {...ICON} aria-hidden="true" />
                </Button>
                <Button href="#how-it-works" variant="secondary">
                  See how it works
                </Button>
              </div>
            </div>

            <div className="rise rise-2">
              <HeroPreview />
            </div>
          </div>
        </section>

        {/* Who it's for */}
        <section aria-label="Who it's for" className="border-y border-line bg-card">
          <ul className="mx-auto grid max-w-[1200px] grid-cols-2 lg:grid-cols-4">
            {businessTypes.map(({ icon: Icon, label, note }, i) => (
              <li
                key={label}
                className={`flex items-center gap-3 px-6 py-6 ${i % 2 === 1 ? "border-l border-line" : ""} ${i >= 2 ? "border-t border-line lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}
              >
                <Icon {...ICON} className="shrink-0 text-ink-3" aria-hidden="true" />
                <div>
                  <p className="text-[15px] font-medium leading-5">{label}</p>
                  <p className="text-[13px] leading-5 text-ink-3">{note}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-[1200px] px-6 py-24 lg:py-32">
          <SectionHead
            kicker="Features"
            title="Everything the floor, the kitchen and the office need"
            body="One account covers ordering, billing and invoicing, the menu, stock, staff and reports. Here is what each part does."
          />

          {/* QR ordering */}
          <div className="mt-20 grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
            <div>
              <h3 className="text-[24px] font-medium leading-8 tracking-[-0.01em]">QR ordering at the table</h3>
              <p className="mt-3 max-w-[30rem] text-[16px] leading-[26px] text-ink-2">
                Guests order on their own phone, so your staff spend less time taking orders and more time serving.
              </p>
              <PointList items={qrPoints} />
            </div>
            <QrTent />
          </div>

          {/* Inventory */}
          <div className="mt-28 grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
            <div className="lg:order-2">
              <h3 className="text-[24px] font-medium leading-8 tracking-[-0.01em]">Inventory that keeps up with the kitchen</h3>
              <p className="mt-3 max-w-[30rem] text-[16px] leading-[26px] text-ink-2">
                Know what each plate costs and what is left on the shelf without counting after every service.
              </p>
              <PointList items={stockPoints} />
            </div>
            <div className="lg:order-1">
              <DishCost />
            </div>
          </div>

          {/* The rest */}
          <div className="mt-28">
            <h3 className="text-[24px] font-medium leading-8 tracking-[-0.01em]">And the rest of the day</h3>
            <ul className="mt-10 grid border-l border-t border-line sm:grid-cols-2 lg:grid-cols-3">
              {moreFeatures.map(({ icon: Icon, title, body }) => (
                <li key={title} className="border-b border-r border-line bg-card p-6 transition-colors duration-150 hover:bg-[#fffdfa]">
                  <Icon {...ICON} className="text-ink-3" aria-hidden="true" />
                  <h4 className="mt-4 text-[15px] font-medium leading-6">{title}</h4>
                  <p className="mt-1 text-[14px] leading-[22px] text-ink-2">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-y border-line bg-card">
          <div className="mx-auto max-w-[1200px] px-6 py-24 lg:py-32">
            <SectionHead kicker="How it works" title="One order, from the table to the report" />
            <ol className="mt-16 grid gap-12 md:grid-cols-3 md:gap-8">
              {flow.map((f, i) => (
                <li key={f.no} className="relative">
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-[13px] text-leaf">{f.no}</span>
                    {i < flow.length - 1 && <span className="ticket-rule hidden flex-1 md:block" aria-hidden="true" />}
                  </div>
                  <h3 className="mt-6 text-[20px] font-medium leading-7">{f.title}</h3>
                  <p className="mt-2 max-w-[22rem] text-[15px] leading-6 text-ink-2">{f.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Setup time */}
        <section id="setup" className="mx-auto max-w-[1200px] px-6 py-24 lg:py-32">
          <div className="grid items-center gap-16 lg:grid-cols-2 lg:gap-20">
            <div>
              <SectionHead
                kicker="Setup"
                title={`Open for orders in about ${totalMinutes} minutes`}
                body="Setup is a guided checklist. You can stop at any step and pick it up later from the same place, and change everything afterwards in settings."
              />
              <div className="mt-10 flex flex-wrap gap-3">
                <Button href={site.links.adminSignup}>
                  Start setup
                  <ArrowRight {...ICON} aria-hidden="true" />
                </Button>
                <Button href={site.links.adminLogin} variant="secondary">
                  Admin log in
                </Button>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[420px] drop-shadow-[0_10px_20px_rgba(31,27,22,0.10)]">
              <div className="ticket-edge-bottom bg-receipt px-6 pb-10 pt-6 font-mono text-[13px] leading-5">
                <div className="flex justify-between text-ink-3">
                  <span>Setup checklist</span>
                  <span>est. min</span>
                </div>
                <div className="ticket-rule my-4" />
                <ol className="grid gap-4">
                  {setupSteps.map((s, i) => (
                    <li key={s.step} className="grid grid-cols-[24px_1fr_32px] gap-x-2">
                      <span className="text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                      <span>
                        <span className="text-ink">{s.step}</span>
                        <span className="block font-sans text-[13px] text-ink-3">{s.note}</span>
                      </span>
                      <span className="text-right tabular-nums text-ink">{s.min}</span>
                    </li>
                  ))}
                </ol>
                <div className="ticket-rule my-4" />
                <div className="flex items-baseline justify-between">
                  <span className="text-ink">Total</span>
                  <span className="text-[20px] font-medium tabular-nums text-leaf">~{totalMinutes} min</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Admin app */}
        <section id="admin-app" className="bg-night text-night-ink">
          <div className="mx-auto grid max-w-[1200px] items-center gap-16 px-6 py-24 lg:grid-cols-2 lg:py-32">
            <div>
              <p className="font-mono text-[12px] text-night-ink-2">Admin app</p>
              <h2 className="mt-3 text-[32px] font-medium leading-[1.12] tracking-[-0.02em] sm:text-[40px]">
                Your restaurant on your phone, even on your day off
              </h2>
              <p className="mt-4 max-w-[34rem] text-[17px] leading-[28px] text-night-ink-2">
                The {site.name} admin app shows live orders, sales and stock for every branch, and notifies you about new orders, low stock and the daily summary. Owners and managers use the same login as the web admin.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <Button href={site.links.adminApp} variant="light">
                  <Smartphone {...ICON} aria-hidden="true" />
                  Get the admin app
                </Button>
                <Button href={site.links.adminLogin} variant="ghostNight">
                  Open web admin
                </Button>
              </div>
            </div>
            <PhoneAlerts />
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-[1200px] px-6 py-24 lg:py-32">
          <SectionHead
            kicker="Pricing"
            title="Start free, pay when you grow"
            body="Prices are per restaurant account, in Indian rupees, before GST. Paid plans include a 14-day trial."
          />
          <div className="mt-16 grid gap-4 lg:grid-cols-3">
            {plans.map((p) => (
              <div
                key={p.name}
                className={`flex flex-col rounded-[16px] border bg-card p-6 ${p.featured ? "border-leaf shadow-[0_8px_24px_rgba(31,27,22,0.06)]" : "border-line-strong"}`}
              >
                <div className="flex items-baseline justify-between">
                  <h3 className="text-[18px] font-medium">{p.name}</h3>
                  {p.featured && <span className="text-[13px] text-leaf">Recommended</span>}
                </div>
                <p className="mt-2 min-h-[44px] text-[14px] leading-[22px] text-ink-2">{p.summary}</p>
                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-[40px] font-medium leading-none tracking-[-0.02em] tabular-nums">
                    ₹{p.price.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[14px] text-ink-3">/ month</span>
                </div>
                <p className="mt-2 text-[13px] text-ink-3">
                  {p.price === 0 ? "Free for as long as you like" : `or ₹${p.yearly.toLocaleString("en-IN")} a year`}
                </p>

                <Button
                  href={site.links.adminSignup}
                  variant={p.featured ? "primary" : "secondary"}
                  className="mt-6 w-full"
                >
                  {p.price === 0 ? "Start free" : `Start ${p.trialDays}-day trial`}
                </Button>

                <div className="ticket-rule my-6" />
                <ul className="grid gap-2 font-mono text-[12px] text-ink-2">
                  {p.limits.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                <ul className="mt-6 grid gap-2">
                  {p.includes.map((f) => (
                    <li key={f} className="grid grid-cols-[16px_1fr] gap-2 text-[14px] leading-[22px] text-ink-2">
                      <Check size={16} strokeWidth={1.5} className="mt-[3px] text-ink-3" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* What it is (plain-language summary for owners comparing software) */}
        <section aria-labelledby="what-it-is" className="border-t border-line">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-24 lg:grid-cols-[5fr_7fr] lg:py-32">
            <SectionHead
              id="what-it-is"
              kicker={`About ${site.name}`}
              title="A restaurant management system with billing built in"
            />
            <div className="grid gap-6 text-[16px] leading-[26px] text-ink-2">
              <p>
                Most restaurants run on a billing machine at the counter, a notebook for stock and a spreadsheet for sales.{" "}
                {site.name} replaces all three. It is restaurant management software that takes the order, sends it to the
                kitchen, settles the bill and records the sale, so the numbers at closing match what was served.
              </p>
              <p>
                As billing software it prints GST tax invoices with service charge and discounts, splits bills between
                guests and keeps a searchable record of every invoice for your accountant. As a restaurant management system it
                runs tables and QR ordering, the menu, inventory, staff and reports for one outlet or many branches.
              </p>
              <p>
                Owners and managers run everything from the{" "}
                <a href={site.links.adminLogin} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-leaf">
                  {site.name} Admin dashboard
                </a>{" "}
                on the web or the admin app on their phone.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            }).replace(/</g, "\\u003c"),
          }}
        />
        <section id="faq" className="border-t border-line bg-card">
          <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-24 lg:grid-cols-[5fr_7fr] lg:py-32">
            <SectionHead kicker="FAQ" title="Questions owners ask before they start" />
            <div className="border-t border-line">
              {faqs.map((f) => (
                <details key={f.q} className="group border-b border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[16px] font-medium leading-6 [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <Plus
                      {...ICON}
                      className="shrink-0 text-ink-3 transition-transform duration-200 ease-out group-open:rotate-45"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="max-w-[36rem] pb-6 text-[15px] leading-[26px] text-ink-2">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="mx-auto max-w-[1200px] px-6 py-24 lg:py-32">
          <div className="flex flex-col items-start justify-between gap-8 rounded-[20px] border border-line-strong bg-card p-8 sm:p-12 lg:flex-row lg:items-center">
            <div className="max-w-[560px]">
              <h2 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[36px]">
                Take your first QR order tonight
              </h2>
              <p className="mt-3 text-[16px] leading-[26px] text-ink-2">
                Create your account, add a branch and your menu, and print the table codes. The Free plan needs no card.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button href={site.links.adminSignup}>Create your account</Button>
              <Button href={site.links.adminLogin} variant="secondary">
                Admin log in
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
