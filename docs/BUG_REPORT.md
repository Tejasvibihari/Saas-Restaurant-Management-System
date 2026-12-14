# Bug Report

## Final summary (Phase 5, 2026-12-14, branch `fix-security`)

**Results**
- **API and unit tests (Vitest, `server/`):** 27 files, 729 tests. 728 pass and 1 is an expected failure: BUG-019, which is still open.
- **Coverage of `server/src`:** 86.95% statements, 72.66% branches, 86.91% functions, 89.42% lines. The target was 80% lines.
- **E2E (Playwright, `e2e/`):** 56 tests, all passing, including 2 sign-in setup steps and 2 expected failures for BUG-020 and BUG-021, which are still open. Two clean full runs in a row.

  | Spec | Tests |
  |---|---|
  | super | 15 |
  | admin | 16 |
  | customer | 8 |
  | landing | 9 |
  | tables | 5 |
  | onboarding | 1 |
  | setup | 2 |

- **Bugs:** 21 found. 18 are fixed (BUG-001 to BUG-018) and 3 are open: BUG-019 (Medium), BUG-020 (Low) and BUG-021 (Low).
- **CI:** `.github/workflows/test.yml` runs the API job and the E2E job on every push and pull request.

**How the tests mark bugs**
- Each open bug has a test that describes the *correct* behaviour and is marked as expected to fail: `it.fails` in Vitest, `test.fail` in Playwright.
- The Playwright tests for BUG-020 and BUG-021 count as expected failures only while their exact symptom is present. Anything else fails them for real.
- When a bug is fixed, its test starts failing. Switch it to a normal test to keep it as a regression test, as was done for every fixed bug.

**Follow-ups logged inside individual bugs** (not separate bugs yet)
- BUG-001: `customer/.env` is not gitignored, and the admin and super dev proxies default to port 3000.
- BUG-009: refund tracking when items are added to a paid order.
- BUG-015: the admin History and Reports CSV exports don't neutralise formulas.

| ID | Severity | Area | Summary |
|---|---|---|---|
| BUG-001 ✅ FIXED | Medium | customer (config) | Customer dev proxy targets port 3000; the API runs on 3009 |
| BUG-002 ✅ FIXED | High | uploads (security) | SVG uploads are accepted and served from the API origin (stored XSS); includes the anonymous payment-screenshot upload |
| BUG-003 ✅ FIXED | High | settings (tenant isolation) | An owner can delete another restaurant's uploaded files through logo replacement |
| BUG-004 ✅ FIXED | High | staff / branches (security) | Staff and managers created without a PIN get a hard-coded default PIN `801109`; the admin "Add Branch" form never sends a PIN |
| BUG-005 ✅ FIXED | Medium | staff | The same mobile number in two formats creates two accounts; one of them can then never sign in |
| BUG-006 ✅ FIXED | Medium | branches | "Create tables now" in the Add Branch form always fails with 400 |
| BUG-007 ✅ FIXED | Low | tables / AI theme | The "answer at least a few questions" check for AI theme generation can never trigger |
| BUG-008 ✅ FIXED | High | orders (permissions) | Any role that can change order status (kitchen, delivery) can also mark the bill as paid |
| BUG-009 ✅ FIXED | Medium | orders | No order/payment state machine: finished orders can be reopened, cancelled orders confirmed as paid, paid orders downgraded by the customer |
| BUG-010 ✅ FIXED | Low | coupons | Adding items to an open order with the same coupon code counts the coupon twice |
| BUG-011 ✅ FIXED | High | billing / Razorpay | Payment verification is not tied to the plan, amount, billing cycle or account, and can be replayed |
| BUG-012 ✅ FIXED | Medium | onboarding | Onboarding endpoints still work after onboarding; the menu step deletes the whole menu of every branch |
| BUG-013 ✅ FIXED | Medium | coupons (permissions) | Branch managers can edit and delete restaurant-wide coupons; owners can attach a coupon to another tenant's branch id |
| BUG-014 ✅ FIXED | Medium | super settings (secrets) | The SMTP password is stored in plain text and copied verbatim into the audit log |
| BUG-015 ✅ FIXED | Low | audit logs | CSV export does not neutralise formulas (`=`, `+`, `-`, `@`); restaurant names end up in the file |
| BUG-016 ✅ FIXED | Medium | uploads (SSRF) | Remote menu images are fetched from any http(s) URL, including internal and cloud-metadata addresses |
| BUG-017 ✅ FIXED | Low | super panel (auth UX) | Signed-out users see the super-admin panel shell instead of being sent to /login (data stays protected by the API) |
| BUG-019 | Medium | super auth (session) | Super-admin "Sign out" doesn't end the session: the logout route it calls doesn't exist |
| BUG-020 | Low | admin menu (permissions / perf) | The Menu page always requests the branch list: 403s for kitchen staff, and the menu loads twice per visit |
| BUG-021 | Low | customer (perf) | Unmemoized cart selector re-renders the whole menu page on every store update while the cart is empty |
| BUG-018 ✅ FIXED | Medium | customer (coupons) | The cart shows the coupon discount, but the placed order is charged in full: `couponCode` is never sent |

---

## BUG-001: Customer app cannot reach the API in local dev — ✅ FIXED (branch `fix-security`)
- **Where:** `customer/vite.config.js:10-22` (proxy `target: "http://localhost:3000"`). There is no `customer/.env`. `server/.env` sets `PORT=3009`, and `admin/.env` and `super/.env` point at 3009.
- **Steps:** start the server (`npm run dev` in `server/`, port 3009), then start the customer app (`npm run dev` in `customer/`) and open `http://localhost:5175/?branch=<id>&token=<qr>`.
- **Expected:** menu loads from the API on 3009.
- **Actual:** `/api/v1/public/menu/branch` is proxied to `localhost:3000`. That gives a connection error, or, if the landing Next.js app is running on its default port 3000, a Next.js 404 page.
- **Workaround used in E2E:** start the customer app with `VITE_API_URL` pointing at the test server. No app change.
- **Fix:** `customer/vite.config.js` now picks the dev proxy target for `/api`, `/uploads` and `/food` in this order:
  1. `VITE_API_PROXY_TARGET`, from `customer/.env` or the shell;
  2. `PORT` from `server/.env`. Vite's `loadEnv` reads only that one key, and it is never sent to the browser;
  3. `http://localhost:3000`, the server's default.
  With the current setup the proxy goes to 3009 with no extra file. The new variable is documented in `customer/.env.example`.
- **Checked:**
  - The config resolves to `http://localhost:3009` with the current `server/.env`, and the override works.
  - A live `vite` dev server forwarded `/api/v1/public/ping` to a stub backend set through `VITE_API_PROXY_TARGET`.
  - The customer build passes.
- **Note:**
  - `customer/.env` is not gitignored (unlike `admin/.env`), so a local `.env` there could be committed by accident. Adding `.env` to `customer/.gitignore` is worth doing.
  - `admin` and `super` also proxy to 3000 by default; they only work because their `.env` sets `VITE_API_URL` directly.

## BUG-002: SVG uploads allowed (stored XSS on the API origin) — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/services/upload.service.js:10-18` (`'image/svg+xml': 'svg'` in `MIME_TO_EXT`). Files are served by `express.static` in `server/index.js` (`/uploads`). `server/src/modules/admin/settings/adminSettings.service.js:48` also allows `svg+xml`.
- **Reachable anonymously:** `POST /api/v1/public/orders/:orderId/submit-payment` with `screenshotDataUrl: data:image/svg+xml;base64,…` (`publicOrders.routes.js:451`).
- **Expected:** only raster images (png, jpg, webp) are stored, or SVGs are sanitised or served with `Content-Disposition: attachment` and a restrictive CSP.
- **Actual:** an SVG with an embedded `<script>` is stored and served as `image/svg+xml` from the API origin. Opening it runs the script with the API's origin, which can make credentialed requests using the `adminToken` cookie.
- **Fix:**
  - **Only raster images are stored.** `upload.service.js` no longer accepts `image/svg+xml`, and the settings validator (`adminSettings.service.js`) no longer allows SVG data URLs.
  - **File bytes are checked.** The first bytes must match the declared PNG, JPEG, WebP or ICO type, for both uploads and remote images (`isImageContent`). Markup labelled as `image/png` is refused.
  - **Old SVG files are neutralised.** `server/index.js` serves `/uploads` with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; …; sandbox`, so scripts in SVGs stored before the fix do not run when opened.
  - **Admin and super panels:** the image pickers no longer offer SVG, and the QR print studio converts an SVG logo to a raster image before using it.
- **Tests:**
  - `tests/api/publicOrders.test.js`: the anonymous SVG screenshot test, now `it`.
  - `tests/unit/services.test.js`:
    - The SVG data URL test, now `it`.
    - Markup disguised as png/jpeg/webp/ico is refused and nothing is written to disk.
    - Real jpeg, webp and ico files are accepted.
    - A remote SVG, or markup served as `image/png`, is not stored.
  - `tests/api/adminSettings.test.js`: an SVG logo data URL gets 400.
  - `tests/api/app.test.js`: `/uploads` responses carry `nosniff` and the sandbox CSP.

## BUG-003: Cross-tenant file deletion through settings logos — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/settings/adminSettings.service.js:46-63` (`validateImageValue` accepts any `/uploads/...` path) and `:150-171` (the previous value is passed to `deleteLocalUpload` when it changes).
- **Steps:** Owner B uploads a logo and gets `/uploads/admin/<B>/logos/x.png`. Owner A sends `PATCH /admin/settings {appearance:{logoUrl:"/uploads/admin/<B>/logos/x.png"}}`, then `PATCH … {appearance:{logoUrl:""}}`.
- **Expected:** A can only reference their own uploads (or only new data URLs and http URLs), and never deletes files outside `admin/<A>/`.
- **Actual:** B's file is deleted from disk. The same works for any file under `server/uploads` (menu images, payment screenshots, QR designs).
- **Same root cause, second path:** when a super admin permanently deletes restaurant A (`DELETE /super-admin/users/:id`), `superAccountDeletion.service.js:94-98` collects every `/uploads/...` string in A's documents and deletes those files, including any that point into B's folder.
- **Fix:** the file deletion itself now checks ownership. `deleteLocalUpload(path, ownerId)` in `server/src/services/upload.service.js` deletes only files inside `uploads/admin/<ownerId>/`. With no valid owner id (24 hex characters) nothing is deleted.
  - Every caller passes the acting tenant: settings logos, menu item replace, delete and bulk delete, splash images, QR designs (reset and orphan cleanup), and super-admin account deletion (the deleted account's own id).
  - Stored paths are no longer trusted for deletion, whichever feature they come from.
- **Trade-offs:**
  - A tenant can still *reference* another tenant's public upload path; they just can't delete it.
  - Files in the old shared folders (`uploads/admin/menu`, `uploads/admin/qr-designs`, used only when no admin id was known) are no longer deleted automatically. They are left on disk rather than risk deleting another tenant's file.
- **Follow-ups (low priority, not built yet):**
  1. **Validate paths on save.** When a logo, splash image, menu image or QR-design image is saved as an `/uploads/...` path, accept only paths inside the restaurant's own folder `uploads/admin/<adminId>/`. Data URLs and http(s) URLs stay allowed; other tenants' paths get 400.
  2. **Clean up the old shared folders.** A one-time script, dry run by default, that lists files in `uploads/admin/menu` and `uploads/admin/qr-designs` that no document references any more, and deletes them only with an explicit `--apply`.
- **Tests:**
  - These three BUG-003 tests are now `it`:
    - `tests/api/adminSettings.test.js`: logo.
    - `tests/api/adminTables.test.js`: splash.
    - `tests/api/superUsers.test.js`: account deletion.
  - New tests:
    - Menu items pointing at another tenant's image: replace, delete and bulk delete all keep the file.
    - A QR design using another tenant's image: replace and reset keep the file.
    - Replacing your own logo still deletes your old file.
    - Unit test of `deleteLocalUpload`: another tenant's folder, the shared folder, traversal, a missing owner and a bad owner id are all ignored, while your own file is deleted.

## BUG-004: Default staff / manager PIN — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/staff/adminStaff.service.js:27-37` (`DEFAULT_STAFF_PIN = '801109'`, used when `pin` is empty). The admin UI `admin/src/features/staff/components/BranchFormModal.jsx:60-86` never sends `manager.pin`.
- **Steps:** Owner adds a branch with a manager phone (no PIN field in the form) → `POST /admin/auth/staff-login {phone, pin:"801109"}`.
- **Expected:** a random PIN shown once to the owner, or creation refused without a PIN.
- **Actual:** login succeeds with the same well-known PIN for every such account, which gives full branch-manager access.
- **Fix:** there is no default PIN of any kind.
  - **Server:** when an owner or manager creates staff, a branch manager (Add Branch, Change Manager) or the onboarding manager without a PIN, the server generates a random 6-digit PIN (`crypto.randomInt`, `server/src/modules/admin/staff/staffPin.js`) and returns it once as `generatedPin`; only its hash is stored. A PIN the owner chooses is used as is, and nothing is returned. Changing the manager to a different person always issues a new PIN; saving the same person keeps theirs.
  - **Reset PIN (new owner action):** `POST /admin/staff/:staffId/reset-pin` (permission `staff.manage`, a manager only in their own branch) and `POST /admin/staff/branches/:branchId/manager/reset-pin` (owner only). Each takes an optional `{ pin }`; without one, a random PIN is returned once.
  - **Admin UI:** a "Login PIN" dialog shows a generated PIN once, with a copy button, after Add Staff, Add Branch, Change Manager, onboarding manager step and Reset PIN. Staff cards and the branch-manager row have a "Reset PIN" button. `801109` no longer appears in the UI.
  - The interim `DEFAULT_STAFF_PIN` env var (first version of this fix) is removed again; the server needs no PIN setting.
- **Existing production data:** `server/src/scripts/assignStaffPins.js` (`npm run migrate:staff-pins`, never run automatically). It finds staff and managers with no PIN or still on the old `801109`.
  - A dry run (the default) prints counts per restaurant.
  - `--apply --out <dir>` sets a random PIN on each and writes one CSV per restaurant (branch, role, name, phone, email, new PIN) for owners to share with their staff.
  - `--skip-old-default` limits it to accounts with no PIN.
  - The CSVs hold PINs in plain text: share them privately, then delete them.
- **Tests:**
  - `tests/api/adminStaff.test.js`:
    - The two BUG-004 tests are now `it`. A random PIN is returned once, it works, `801109` is refused, and it never appears in list responses.
    - Chosen PINs return nothing.
    - Reset PIN for staff and manager, covering permissions and tenant isolation.
    - Change Manager: the same person keeps their PIN; a new person gets a new one.
  - `tests/api/adminOnboarding.test.js`: the manager step issues a PIN once.
  - `tests/api/staffPinMigration.test.js`: dry run, apply, second run, `--skip-old-default`, CSV output.

## BUG-005: Duplicate mobile numbers in different formats — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/staff/adminStaff.service.js:40-61` (only whitespace is stripped) and `:479-485` (exact-string duplicate check). Login (`adminAuth.service.js:443-466`) matches on the last 10 digits and takes the first match.
- **Steps:** Restaurant A adds staff `9822200012`; restaurant B adds staff `+919822200012`.
- **Expected:** 409, because it is the same mobile number.
- **Actual:** both are created. At login `findOne` returns one of them; if the PIN belongs to the other account, login fails with 401, so one person can never sign in.
- **Fix:** new `server/src/modules/admin/staff/phoneMatch.js`.
  - **Same comparison as login.** Numbers are compared by their last 10 digits, so `9822200012`, `+919822200012`, `09822200012` and `+91 98222-00012` count as one number.
  - **Both account types.** A number already used by any staff account, or by any active (not revoked) branch manager in any restaurant, is refused with 409.
  - **Applied** when adding staff, adding a branch with a manager, changing a branch manager, and in the onboarding manager step. Re-saving a branch's own manager is allowed.
  - **Storage.** New phones are stored without spaces, dashes, dots or brackets.
- **Existing data:** `server/src/scripts/findDuplicatePhones.js` (`npm run report:duplicate-phones`) is **report only** and changes nothing. It lists every group of staff and active managers that share a login number, with restaurant, branch, name and status, so each group can be fixed by hand.
- **Tests:**
  - `tests/api/adminStaff.test.js`:
    - The BUG-005 test is now `it`.
    - Other formats (0-prefix, 91, spaces, dashes, brackets) are refused; a different number is accepted and stored normalised.
    - A staff number can't become a manager number, and the reverse.
    - The same manager can be re-saved with a reformatted number.
  - `tests/api/adminOnboarding.test.js`: the manager step refuses a staff number.
  - `tests/api/duplicatePhones.test.js`: the report groups across restaurants, ignores revoked managers and changes nothing.

## BUG-006: "Create tables now" on Add Branch always fails — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/staff/adminStaff.service.js:216-235` calls `bulkCreateTables`, which runs `assertBranchGeofenceConfigured` (`adminTables.service.js:84-99`). A branch that is still being created has no geo-fence, so this always throws 400, and the new branch and manager are rolled back.
- **Steps:** Admin → Branches & Staff → Add Branch → tick "Create tables now" → Save.
- **Expected:** branch created with tables (or the option hidden until a geo-fence is set).
- **Actual:** `400 Please set up the branch geo-fence … before creating tables.`, and no branch is created.
- **What the geo-fence protects:** customer dine-in ordering. `POST /public/orders` refuses a dine-in order with 403 unless the branch has a geo-fence and the customer's GPS position is inside its radius (`publicOrders.routes.js`); the public menu reports `geofenceEnabled` to the customer app. Takeaway orders don't need it, but `createTable` requires it for every table, including the takeaway QR. So the check stays.
- **Fix:**
  - **Admin UI:** the Add Branch form (`BranchFormModal.jsx`) no longer offers "Create tables now" or the takeaway QR, because a branch being created can never have a geo-fence yet. In their place, a short note says: create the branch, set its geo-fence in **Tables & QR**, then add tables.
  - **Server:** `createBranch` refuses `tables.enabled` with 400 before creating anything ("set its geo-fence in Tables & QR before adding tables"), instead of creating the branch and manager and rolling them back.
- **Tests:** `tests/api/adminStaff.test.js`:
  - The BUG-006 test is now `it`: asking for tables gets 400, and no branch, manager or table is created.
  - The same branch is created without tables; once its geo-fence is set, `POST /admin/tables/bulk-create` works.

## BUG-007: AI theme "no answers" check is dead code — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/tables/adminTables.service.js:770-785`. `combinedContext` always contains the line `Theme Brightness Mode: …`, so `if (!combinedContext)` is never true.
- **Steps:** `POST /admin/tables/theme/generate-ai` with `{}`.
- **Expected:** 400 "Answer at least a few theme questions before generating."
- **Actual:** 200. A theme is generated from nothing, or a Gemini call is spent on an empty brief.
- **Fix:** `generateBranchThemeWithAi` now checks the user's own answers before building the prompt: `cuisine`, `restaurantType`, `emotion`, `foodType`, `description` or the older `prompt` field. With none of them it returns 400, and no Gemini call is made. `branchName` and `themeMode` don't count as answers: the admin wizard always fills them in, and its own "has the user answered" check ignores them too. The unreachable old check is removed.
- **Tests:** `tests/api/adminTables.test.js`:
  - The BUG-007 test is now `it`.
  - Branch name with theme mode, blank answers, and a non-string answer all get 400, and Gemini is never called.
  - Any single real answer (each of the six fields) is enough.

## BUG-008: Kitchen / delivery staff can mark bills as paid — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/orders/adminOrders.routes.js:54-58`. `PATCH /:id/status` is open to `orders.update_status`, `kitchen.kds` or `billing.collect`. `adminOrders.service.js:120-125` then honours `markPaid: true` for anyone who reaches it.
- **Steps:** log in as a kitchen staff member (default permissions, no `billing.collect`) → `PATCH /admin/orders/<id>/status {status:"ready", markPaid:true}`.
- **Expected:** 403, or `markPaid` ignored without `billing.collect`.
- **Actual:** the order becomes `paid` with an invoice, and the kitchen user's name is recorded as the cash collector. This can hide unpaid orders.
- **Fix:**
  - **Server:** `PATCH /admin/orders/:id/status` now checks who can collect payment: the owner, the branch manager, or staff with `billing.collect` (or `*`). This is `canCollectPayment` in `adminOrders.controller.js`, passed to `updateOrderStatus`. Anyone else gets 403 and nothing changes when they:
    - send `markPaid: true`;
    - complete an **unpaid** pay-at-desk order, which would otherwise mark it paid automatically. An already-paid order can still be completed.
  - **Admin UI (`OrdersPage.jsx`):** `markPaid` is sent only by users who can collect payment. For other users, "Complete & Close" on an unpaid pay-at-desk order is replaced by a note that a cashier or manager collects payment. A refused status change now shows its error message instead of failing silently.
- **Tests:** `tests/api/adminOrders.test.js`:
  - The kitchen BUG-008 test is now `it`.
  - Delivery and waiter staff are refused too; `markPaid: false` still works.
  - A waiter cannot complete an unpaid pay-at-desk order, but can once it is paid.
  - Cashier, staff given `billing.collect`, manager and owner can all mark paid.

## BUG-009: No order / payment state machine — ✅ FIXED (branch `fix-security`)
- **Where:** `adminOrders.service.js:96-118` (`updateOrderStatus` accepts any status from any status), `:159-200` (`verifyOrderPayment` confirms cancelled orders and sets them to `completed`), `publicOrders.routes.js:440-462` (`submit-payment` sets `verification_pending` regardless of the current payment status).
- **Steps / Actual:**
  1. A `completed`/`paid` order → `PATCH …/status {status:"placed"}` → 200, the order is back in the kitchen queue.
  2. A `cancelled` order → `PATCH …/verify-payment {action:"confirm"}` → 200, `completed` + `paid`, which inflates revenue.
  3. Staff mark an order `paid`; the customer calls `POST /public/orders/:id/submit-payment` → the payment status goes back to `verification_pending`.
- **Expected:** invalid transitions are refused with 400.
- **Fix:** a state machine in `adminOrders.service.js` (`assertStatusTransition`) plus checks on the payment routes.
  - **Order status (`PATCH /admin/orders/:id/status`):**
    - Forward along placed → preparing → ready → served → completed: anyone with status rights. Steps may be skipped.
    - **One** step back: owner or branch manager only. Staff get 403; two or more steps get 400.
    - `completed` and `cancelled` are final (400), even for the owner.
    - Cancelling an order that is paid or awaiting verification needs a collector (owner, manager or `billing.collect`).
    - Repeating the current status is a no-op, with no repeat notifications or inventory moves.
  - **Payments:**
    - `verify-payment` (confirm *and* reject) is for collectors only. Before this, `orders.update_status` was enough, so a waiter could confirm a payment.
    - Confirm is refused on a cancelled order and on an already-paid order (one invoice only).
    - Reject is refused unless a payment is awaiting verification.
    - `markPaid` is refused on a cancel or a cancelled order. Repeating `markPaid` keeps the first invoice and `paidAt`.
  - **Customer routes:** `submit-payment` is refused once the order is paid; a rejected or pending payment can be re-submitted. The customer cannot cancel an order that is paid or awaiting verification.
  - **Admin UI:** the existing "Cancel order?" confirmation now says cancelling cannot be undone, and warns that any refund must be handled separately when the order already has a payment.
- **Tests:**
  - The three BUG-009 tests are now `it`.
  - New tests: final states, skipping forward, same-status no-op, one step back (owner and manager yes, kitchen 403, two steps 400), cancelling paid or pending orders, `markPaid` on a cancel, a repeated `markPaid` keeping the invoice, confirm and reject roles, confirm twice, reject without a submission, and customer re-submit and cancel rules.
- **Follow-ups (not built yet):**
  1. **Adding items to a paid order.** The customer (`POST /public/orders`, append path) and staff (POS append) can add items to an order already marked `paid`. The total grows while the order still shows paid, so the extra amount is never collected. Options: refuse appends to paid orders and start a new order, or move the order back to a "balance due" payment state.
  2. **Refund tracking for cancelled paid orders.** A collector can now cancel a paid order, but nothing records whether or how the money was refunded. Revenue reports exclude cancelled orders, so the payment simply disappears. Suggested: `refundStatus` / `refundedAmount` / `refundedBy` / `refundedAt` on the order, a "Mark refunded" action, and a refunds line in reports.

## BUG-010: Coupon counted twice when adding to an open order — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/public/publicOrders.routes.js:385-400`. On the "append to open order" path `recordCouponRedemption` runs again whenever `couponCode` is sent.
- **Steps:** place an order with `couponCode: "X"`, then add items from the same device session, sending `couponCode: "X"` again.
- **Expected:** `usedCount` 1.
- **Actual:** `usedCount` 2. This exhausts `usageLimit` early, and with `perUserLimit: 1` the second request is rejected. The customer web app only sends the coupon on the first order, so this is reachable through the API only.
- **Also found while fixing:** when the customer app adds items without resending the code (its normal path), re-checking the coupon could fail on the order's *own* earlier use. That happens once the usage limit or per-customer limit is reached by this very order. The error was swallowed, so the order quietly lost its discount.
- **Fix:**
  - **Append path (`publicOrders.routes.js`):** when the coupon is already on the order (compared with the same `normalizeCode` the coupon service uses), the redemption is not recorded again.
  - **Coupon check:** `validateAndComputeCoupon` takes `alreadyRedeemedOrderId`. With it, the order's own earlier use is not counted against `usageLimit` or `perUserLimit`, so the discount is kept and a resend isn't refused.
  - **Unchanged:** a coupon added to an open order for the first time is still validated and counted once.
- **Tests:** `tests/api/publicOrders.test.js`:
  - The BUG-010 test is now `it`.
  - New tests: with `perUserLimit: 1` and `usageLimit: 1`, adding items (with and without resending the code) keeps the discount and records one redemption; a coupon added later is counted once, and a used-up coupon is still refused on another order.

## BUG-011: Razorpay subscription verification can be cheated — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/onboarding/adminOnboarding.service.js:422-447`. Only `HMAC(order_id|payment_id)` is checked. The `planId` and `billingCycle` come from the request body and are never compared with the Razorpay order (amount and notes), and nothing records that a payment id was already used.
- **Steps:**
  1. Create an order for a ₹99 monthly plan and pay it.
  2. Call `POST /admin/onboarding/razorpay/verify` with that `order_id`/`payment_id`/`signature`, but `planId` of the most expensive plan and `billingCycle: "yearly"`.
  3. Send the same proof from a second account.
- **Expected:** 400 for both.
- **Actual:** both accounts get the expensive yearly plan for the price of one cheap payment.
- **Fix hint:** fetch the order from Razorpay (or store it server-side when it is created), compare amount, currency and `notes.planId`/`notes.adminId`/`notes.billingCycle`, and store used payment ids.
- **Fix:** after the signature check, `verifyOnboardingRazorpayPayment` fetches `GET /v1/orders/:id` from Razorpay and requires amount, currency, `notes.adminId`, `notes.planId` and `notes.billingCycle` to match the request; otherwise 400 (502 if Razorpay cannot be reached). Each payment is stored in the new `SubscriptionPayment` collection (unique `paymentId`), so a payment can activate a plan only once.
- **Tests:** `tests/api/adminOnboarding.test.js`: 4 BUG-011 tests (cheap→expensive plan, monthly→yearly, other account, same account twice) plus a 502 test, all `it`.

- **Follow-up (not built yet): 502 `pending_verification` handling.** Today, if Razorpay cannot be reached when the payment is verified, the request fails with 502 and nothing is saved. The customer has paid but the plan is not active, and they must retry. Suggested:
  - Save the payment as `pending_verification` (order id, payment id, admin, plan, cycle) and tell the user the payment is being confirmed.
  - A Razorpay webhook (`payment.captured` / `order.paid`) or a background retry runs the same order checks and activates the plan.
  - Expired or failed checks are flagged for support.

## BUG-012: Onboarding menu step wipes the live menu — ✅ FIXED (branch `fix-security`)
- **Where:** `adminOnboarding.service.js:242-279`, `MenuItem.deleteMany({ adminId })` at line 269. The onboarding routes do not check `onboarding.isComplete`.
- **Steps:** a restaurant with a full menu in several branches → `PATCH /admin/onboarding/menu {choice:"manual_items", items:[{name:"Tea",price:10}]}`.
- **Expected:** refused once onboarding is complete, or at least limited to the main branch.
- **Actual:** every dish in every branch is deleted, including images, recipes and inventory links, and replaced by "Tea".
- **Fix (`saveMenuStep` in `adminOnboarding.service.js`):**
  - Once `onboarding.isComplete` is true, `PATCH /admin/onboarding/menu` is refused with 409 ("Manage your menu from the Menu page") and nothing is changed.
  - During onboarding, re-sending the step replaces only the main branch's items (`{ adminId, branchId: mainBranch }`); other branches are never touched.
  - The other onboarding steps still work after completion. They edit the restaurant, main branch, manager or theme, the same things the normal settings pages change, and are not destructive.
- **Tests:** `tests/api/adminOnboarding.test.js`:
  - The BUG-012 test is now `it`: 409 after completion, and every dish is kept.
  - During onboarding, a second submission replaces only the main branch's starter items; another branch's and another restaurant's dishes stay.

## BUG-013: Coupon permission gaps — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/admin/coupons/adminCoupons.service.js:139` and `:213`. The branch check is skipped when `coupon.branchId` is null (restaurant-wide coupon). At `:196-199`, an owner's `branchId` is only checked for format, not ownership.
- **Steps / Actual:**
  1. A branch manager can `PATCH`/`DELETE` a restaurant-wide coupon created by the owner (200).
  2. An owner can `PATCH /admin/coupons/:id {branchId:"<another tenant's branch>"}` (200). This is a data-integrity issue; the coupon then never applies anywhere.
- **Expected:** 403 for (1), 404 for (2).
- **Fix:** in `adminCoupons.service.js`:
  - **Managers:** a branch manager may edit, pause or delete only coupons of their own branch. Restaurant-wide coupons (`branchId` null) are owner-only, so a manager gets 403.
  - **Owners:** moving a coupon to a branch checks that the branch belongs to the restaurant; otherwise 404. Moving it back to "all branches" still works.
  - **Admin UI:** on the Coupons page, a manager sees "All-branch coupon · managed by the owner" in place of Pause/Edit/Delete on restaurant-wide coupons.
- **Tests:** `tests/api/adminCoupons.test.js`:
  - Both BUG-013 tests are now `it`.
  - New tests: a manager can't edit or pause a restaurant-wide coupon but can still change their own branch's coupon; an unknown branch gets 404; an owner can move a coupon to their branch and back.

## BUG-014: SMTP password in plain text and in the audit log — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/models/superAdmin/superSetting.model.js:153-159` (`notifications.smtp.pass` is stored as plain text, despite the warning at the top of the same file) and `server/src/modules/superAdmin/settings/superSettings.controller.js:163` (`metadata: { …, payload: body }`).
- **Steps:** `PATCH /super-admin/settings {notifications:{smtp:{pass:"secret"}}}` → `GET /super-admin/audit-logs/<id>`.
- **Expected:** secrets are kept out of the DB or encrypted, and always redacted from audit metadata.
- **Actual:** the password is visible in the settings response and permanently in the audit log.
- **Fix:**
  - **Key:** new required env var `SETTINGS_ENCRYPTION_KEY`, 64 hex characters (`openssl rand -hex 32`). `config/env.js` refuses to start without a valid one. It is documented in `server/.env.example`. If the key is lost, the SMTP password must be entered again.
  - **Encryption:** `utils/secretBox.js` uses AES-256-GCM with a random IV, stored as `enc:v1:<iv>:<tag>:<data>`.
  - **Saving:** `PATCH` and `POST /super-admin/settings` encrypt a new `smtp.pass`. An empty value keeps the saved one; `null` clears it. Saving only an empty pass no longer risks wiping the other SMTP fields.
  - **Responses:** every settings JSON response has `smtp.pass: ""` plus `smtp.passSet`.
  - **Sending:** `sendSmtpEmail` decrypts just before connecting. `SMTP_PASS` from the environment is used only when no password is saved; after a decryption failure the send fails, with a log line that has no secret in it.
  - **Super panel:** the password field reads "Saved: leave blank to keep", with a "Remove saved password" switch (sent as `pass: null`).
- **Audit-log redaction (every action):** `recordSuperAuditLog` passes metadata through `utils/redactSecrets.js`.
  - **Matching:** a value is replaced with `[REDACTED]` when its key is *exactly* one of these names (case-insensitive), at any depth, including inside arrays: `pass`, `password`, `currentPassword`, `oldPassword`, `newPassword`, `confirmPassword`, `passwordHash`, `secret`, `clientSecret`, `keySecret`, `apiSecret`, `webhookSecret`, `apiKey`, `token`, `accessToken`, `refreshToken`, `idToken`, `pin`, `newPin`, `pinHash`, `premiumPinHash`, `otp`, `otpHash`.
  - **Not hidden:** look-alikes such as `pincode`, `isPinned`, `pinLength`, `refreshTokenDays`, `passwordPolicy`, `publicKey` and `devicePushTokens`. Empty values (`""`, `null`) are kept, so a cleared secret is still visible as cleared.
  - **Effect on existing audit fields:** only `settings.update` → `metadata.payload.notifications.smtp.pass`. All other audit actions log ids, counts, statuses, plan or feature keys, or `updatedFields` (key names as values, which are not redacted), and no settings field other than `smtp.pass` has a listed name. `user.subscription_update` logs the request body (`planId`, `features`) and is unaffected unless a body ever carries one of the listed keys.
- **Existing data:** `npm run migrate:smtp-secrets` (`server/src/scripts/secureSmtpSecrets.js`) is a dry run by default and prints counts and ids only. With `--apply` it:
  - encrypts a plain-text password in `super_settings`;
  - replaces secret values in old `super_audit_logs` metadata with `[REDACTED]`, changing nothing else and deleting nothing.
  It is safe to run twice. It has **not** been run against any real database.
- **Tests:**
  - The BUG-014 test is now `it`.
  - `tests/api/superPlatform.test.js`: password stored encrypted and never returned; empty keeps it; `null` clears it; invalid type gets 400; redaction across actions.
  - `tests/unit/secretBox.test.js`: round trip, tamper and wrong key, startup check, the exact key list and look-alike fields.
  - `tests/unit/services.test.js`: decrypt on send, env fallback only when nothing is saved, no leak on failure.
  - `tests/api/smtpSecretsMigration.test.js`: dry run, apply, no-op second run, no secret in the output.

## BUG-015: CSV formula injection in audit export — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/modules/superAdmin/auditLogs/superAuditLogs.service.js:203-209` (`escapeCsvCell` only quotes `"`, `,` and newlines).
- **Steps:** a restaurant is named `=HYPERLINK("http://evil.test","Click")`. A super admin changes its status (the name goes into `targetLabel`), then exports the audit CSV and opens it in Excel or Sheets.
- **Expected:** cells starting with `=`, `+`, `-` or `@` are prefixed with `'`.
- **Actual:** the cell is exported as a live formula.
- **Fix:** `escapeCsvCell` (now exported) puts a `'` before any cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return, before the usual quoting. Excel and Sheets then show the text instead of running it. Ordinary values are unchanged.
- **Tests:** `tests/api/superPlatform.test.js`:
  - The BUG-015 test is now `it` and checks the exact neutralised cell.
  - New tests: every start character in several columns; ordinary values unchanged.
- **Follow-up (not built, lower risk):** two admin-panel CSV exports are built in the browser and don't neutralise formulas either. Their text comes from the restaurant's own staff, not from other tenants:
  - Stock history (`admin/src/features/inventory/components/HistoryPanel.jsx`, `toCsv`): item names, staff names, notes.
  - Sales report (`admin/src/features/reports/pages/ReportsPage.jsx`, `exportCsv`): dish names.
  The same `'` prefix rule should be applied there.

## BUG-016: SSRF through remote menu images — ✅ FIXED (branch `fix-security`)
- **Where:** `server/src/services/upload.service.js:65-80` (`saveRemoteImage` fetches any `http(s)://` URL). It is reached from menu item create/update with an `imageUrl` and from AI menu import (owner and manager).
- **Steps:** `POST /admin/menu/items {name:"x", price:1, imageUrl:"http://169.254.169.254/latest/meta-data/"}`.
- **Expected:** private, loopback and link-local addresses are refused, and redirects to them are not followed.
- **Actual:** the server makes the request from inside its network. The response is kept only if it has an image content type, so this is mostly blind SSRF (port scanning, internal GET side effects).
- **Fix:** remote images are downloaded with `httpGetPublic` (`server/src/utils/publicUrl.js`), built on Node's `http`/`https` with no new dependency, instead of `fetch`.
  - **Public addresses only.** A host is refused if any address it resolves to is loopback, 0/8, 10/8, 172.16/12, 192.168/16, 100.64/10, 169.254/16 (cloud metadata), multicast or reserved; IPv6 `::1`, `::`, `fc00::/7`, `fe80::/10` or `ff00::/8`; or IPv4 inside IPv6 (`::ffff:` and NAT64 forms). Also refused: `localhost`, URLs with a username or password, and anything other than http(s).
  - **Pinned IP, no rebinding.** The DNS lookup happens once, inside the socket's own `lookup` hook. Every address is checked there and the connection uses exactly those addresses, so no second lookup can swap in an internal one. Literal IPs are checked before connecting.
  - **Redirects:** followed by hand, at most 3, and each hop is checked and pinned the same way. A public URL that redirects to `127.0.0.1` or `169.254.169.254` is refused without contacting the target.
  - **Limits:** 5 MB, checked against `Content-Length` and the streamed bytes; 10 s total deadline across all hops.
  - **Refused URLs:** never fetched. The menu item keeps the URL as typed, which only the customer's own browser loads.
- **Tests:**
  - `tests/unit/publicUrl.test.js` (new), against real local HTTP servers: a "public" one on 127.0.0.2 and an "internal" sentinel on 127.0.0.1 that must never be hit. It covers:
    - Downloads work by IP and by hostname.
    - Blocked targets in every form (loopback, IPv6, hex and decimal IPs, mixed DNS answers, metadata, credentials, ftp).
    - Redirects to 127.0.0.1, 169.254.169.254 or an internal hostname are refused, and the target is never contacted.
    - A public redirect is followed; a redirect loop stops after 3.
    - DNS rebinding: exactly one lookup per connection, and the socket uses the address that passed.
    - Size cap, both declared and streamed; the timeout; and an `isPublicAddress` table.
  - `tests/unit/services.test.js`: the BUG-016 test is now `it`. `saveRemoteImage` uses the guarded transport with 5 MB / 10 s.
  - `tests/api/adminMenu.test.js`: an internal `imageUrl` on a menu item is never fetched.
  - Tests never do real DNS (`tests/helpers/dns.js`). Other remote-image tests route the transport through the stubbed `fetch` (`tests/helpers/remote.js`).

---

## BUG-017: Super panel has no sign-in guard — ✅ FIXED (branch `fix-security`)
- **Where:** `super/src/layouts/AdminLayout.jsx`: the panel routes rendered without checking for a session.
- **Steps:** with no super-admin session, open `http://<super-panel>/plans` (or any panel route).
- **Expected:** redirect to `/login`.
- **Actual:** the full panel (navigation, page headings) rendered, with "Couldn't load plans / Authentication required." The API refused every request, so no data leaked; it was a UX problem and exposed the panel's layout.
- **Fix:**
  - New `GET /api/v1/super-admin/auth/me`, behind the existing `requireSuperAdmin`, returns `{ id, name, email, role }` only.
  - New `super/src/features/auth/components/RequireSuperAdmin.jsx` wraps the panel routes in `App.jsx`. While it checks, it shows a spinner.
  - On a 401 it sends the user to `/login` and remembers the page they asked for; `useLogin` already returns there after sign-in.
  - If the server can't be reached, it shows "Try again" instead of bouncing to login.
  - If the session ends while the panel is open, the next API call that answers 401 also returns to `/login`. Auth routes are excluded; no other super route uses 401, since the AI PIN check deliberately answers 400.
- **Tests:**
  - `server/tests/api/superAuth.test.js`, "GET /super-admin/auth/me": 401 with no session, a bad token, or a deleted admin; 200 with no secrets in the response.
  - `e2e/tests/super.spec.js`, "BUG-017: a signed-out visitor is sent to /login, then back to the page they asked for".
  - `e2e/tests/super.spec.js`, "BUG-017: when the session ends mid-use, the panel returns to /login".

## BUG-018: Customer coupon is shown but never charged — ✅ FIXED (branch `fix-security`)
- **Where:** `customer/src/features/menu/hooks/useBranchMenu.js:169-185`. `CartModal.jsx:119` passes `couponCode` to `onPlaceOrder`, but `placeOrder({ items, customerName, customerPhone, customerNote })` drops it and never puts it in the `POST /api/v1/public/orders` body.
- **Steps:** open a takeaway QR menu, add Paneer Tikka (₹200) and Butter Naan (₹50), apply `WELCOME10` in the cart ("WELCOME10 applied · You save ₹25"), place the order.
- **Expected:** order total ₹225, coupon recorded on the order and its usage counted.
- **Actual:** order total ₹250; no coupon on the order, no redemption recorded. The customer is told they save ₹25 and is then billed the full amount. The server side is correct (API tests apply `couponCode` properly); only the customer app's request is missing the field.
- **Fix:** `placeOrder` now accepts `couponCode` and sends it in the request body when a coupon is applied. No server change was needed.
- **Test:** `e2e/tests/customer.spec.js`, "BUG-018: an applied coupon is charged on the placed order", now a normal test: it checks the order's Total Amount is ₹225.

## BUG-019: Super-admin sign-out leaves the session alive — OPEN (found while fixing BUG-017)
- **Where:** `super/src/features/auth/hooks/useLogout.js` calls `POST /api/v1/super-admin/auth/logout`. `server/src/modules/superAdmin/auth/superAuth.routes.js` has no such route, so the call returns 404 and is silently ignored.
- **Steps:** sign in to the super panel, click Sign out, then open `/dashboard` again (or reuse the `superAdminToken` cookie).
- **Expected:** the session cookie is cleared, and the panel asks for sign-in again.
- **Actual:** the page goes to `/login`, but the `httpOnly` cookie is never cleared and stays valid for its full 24 hours. Anyone using the same browser afterwards (a shared office PC, for example) is signed in as the super admin.
- **Fix idea (not applied):** add `router.post('/logout', logout)` that clears `superAdminToken` with the same cookie options, as the admin app's logout does.
- **Test:** `server/tests/api/superAuth.test.js`, `it.fails('BUG-019: logout clears the session cookie')`.

## BUG-020: Menu page requests data some roles may not read, and loads twice — OPEN (found in Phase 4)
- **Where:** `admin/src/features/menu/hooks/useMenu.js:13-46`. `loadAll` always calls `GET /api/v1/admin/staff/branches`, which needs `staff.view` or `staff.manage` (`server/src/modules/admin/staff/adminStaff.routes.js:36`). It then calls `setActiveBranchId`, which is one of its own `useCallback` dependencies, so the effect runs `loadAll` a second time.
- **Steps:** sign in as kitchen staff (PIN), open Menu, and watch the network panel. Then sign in as owner, open Menu, and count requests.
- **Expected:** no request the role isn't allowed to make, and one load of categories and items per visit.
- **Actual:**
  - Kitchen staff: `403 GET /admin/staff/branches` (three times in dev) plus console errors. The page still works because the error is swallowed by `.catch(() => null)`.
  - Every role: categories and items are fetched twice per visit, the second time with `?branchId=…` (three times in dev, where StrictMode adds one).
- **Fix idea (not applied):**
  - Request branches only when the user can see staff, or when there is more than one branch (the selector only shows then).
  - Keep the resolved branch id in a ref, or stop listing `activeBranchId` as a dependency of `loadAll`.
- **Test:** `e2e/tests/admin.spec.js`, "BUG-020: kitchen staff can open every permitted page without failed API calls". It is marked as expected to fail only while exactly this 403 is the problem.

## BUG-021: Customer menu page re-renders on every store change — OPEN (found in Phase 4)
- **Where:** `customer/src/features/menu/pages/BranchMenuPage.jsx:67-69`: `useSelector((state) => state.cart.itemsByToken[qrParams.token] ?? [])` returns a new `[]` each time while the cart is empty.
- **Steps:** open any QR menu link and watch the console.
- **Expected:** no warnings; the page re-renders only when its own data changes.
- **Actual:** React-Redux warns "Selector unknown returned a different result when called with the same parameters". With an empty cart, the menu page (the largest component in the app) re-renders on every Redux update. It is worse on low-end phones with long menus.
- **Fix idea (not applied):** use a shared `const EMPTY_CART = []` constant as the fallback, or a memoized selector.
- **Test:** `e2e/tests/customer.spec.js`, "BUG-021: the menu page logs no React/Redux warnings". It is marked as expected to fail only while that warning is present.

## Not an app bug: intermittent test-worker crash on Windows
On the development machine (Windows 11, Node 24.15, Vitest 5.1.2 / Vite 8 / rolldown 1.4), roughly half of full runs lose 1 to 4 test files: "Worker exited unexpectedly with exit code 3221226505 (0xC0000409)". It hits a different file each time and never at a failing assertion. These were tried without success:
- replacing native `bcrypt` with a pure-JS stand-in
- `--pool=threads`
- `--pool=vmForks`
- `--no-isolate`
- `--maxWorkers=2`
- `--no-file-parallelism` (this was worse)

Node's `--report-on-fatalerror` writes no report, which suggests a native fast-fail in the tool chain rather than in app code. A run where all 22 files complete has 0 failures. If a file crashes, rerun; CI on Linux is not expected to be affected.
