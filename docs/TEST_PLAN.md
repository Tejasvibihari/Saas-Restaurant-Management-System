# Test Plan — SaaS Restaurant Management System

Status: **Phase 1 draft, waiting for approval.** Nothing outside `docs/` has been changed.

## 1. What exists today

### 1.1 Apps and ports

| App | Stack | Dev port | API base |
|---|---|---|---|
| server | Express 5 + Mongoose 9, ESM | `PORT` from `server/.env` (3009) | `/api/v1` |
| super | Vite + React Router | Vite default 5173 (no port set) | `VITE_API_URL` = :3009 |
| admin | Vite + React Router | Vite default 5173 → becomes 5174 when super is already running | `VITE_API_URL` = :3009 |
| customer | Vite + Redux, no router (query-string driven) | 5175 (set in config) | no `.env`; Vite proxy → **:3000** |
| landing | Next.js 16 | Next default 3000 | static, links to admin |

For E2E I will pin ports from the command line (super 5173, admin 5174, customer 5175, landing 3100, server 3019), so the app configs stay untouched.
**Phase 3 change:** the E2E stack uses super 5183, admin 5184, customer 5185, landing 3100, API 3019 and a control port 3020, so it can run next to your own dev servers on 5173/5174. The specs are JavaScript (`e2e/tests/*.spec.js`), not TypeScript.

### 1.2 Roles (confirmed in `server/src/middleware/*`)

| Role | How it authenticates | Scope |
|---|---|---|
| Super admin | JWT (`role: superAdmin`) in the `superAdminToken` **cookie only** | whole platform |
| Restaurant owner (`admin`) | JWT (`userType: admin`) as a Bearer header or the `adminToken` cookie | all of their branches, `permissions: ['*']` |
| Branch manager | JWT `userType: branch_manager` | one branch, `['*']` |
| Branch staff | JWT `userType: staff`, PIN login | one branch, granular permissions (12 keys; role defaults for kitchen, waiter, cashier, delivery, host and other) |
| Customer | **no account**: QR `token` + `branchId` + device `sessionId` | one table/takeaway QR |

Guards: `requireSession` (any restaurant user), `requireAdmin` (owner only), `requireManagerOrOwner`, `requirePermission(...)`, `requireManagerOrCashier`, `requireSuperAdmin`. A suspended owner blocks their managers and staff with a 403.

### 1.3 Models (22)
Admin, AdminSetting, Branch, BranchManager, BranchStaff, Coupon, DevicePushToken, InventoryExpense, InventoryItem, InventoryTransaction, MenuCategory, MenuItem, MobileOAuthTicket, Notification, Order, SignupOtp, Table, AppRelease, Feature, Plan, SuperAdmin, SuperAuditLog, SuperNotification, SuperSetting, SupportThread. Tenant key: `adminId` (+ `branchId`).

### 1.4 Side effects and external calls (all mocked in tests)
- **Uploads**: base64 data URLs only (no multipart), saved by `upload.service.saveBase64Image` into `server/uploads/<folder>`. Used by: menu item images, settings appearance, table splash and QR design, customer payment screenshot. `saveRemoteImage` downloads remote images.
- **Outbound HTTP** (`fetch`): Google OAuth (tokeninfo, userinfo, token), OpenAI and Gemini (menu AI), Google CSE (image search), Razorpay orders, Expo push send and receipts. Tests replace global `fetch`.
- **Email**: `nodemailer` in `notificationDispatch.service.js` (OTP, reset, verification). Tests mock the transport and read the OTP from the captured email.
- **Sockets / cron**: none found (no socket.io, no `setInterval`, no cron).
- **Rate limits**: `express-rate-limit` on admin auth, super auth, AI PIN unlock and public app-version. Tests that hit them repeatedly get a fresh app instance per file, and one test per limiter checks for the 429.

## 2. Test setup (Phase 2)

- Jest (ESM via `--experimental-vm-modules`), Supertest against the exported `app` (`server/index.js` exports it without listening), and mongodb-memory-server.
- **DB safety guard** (`tests/setup/env.js`, runs before anything imports `config/env.js`): sets `MONGODB_URI` to the in-memory URI. `dotenv` does not override variables that are already set, so `server/.env`'s database is never read. The guard aborts the run unless the URI is a memory-server URI or its database name ends in `_test`.
- Test `JWT_SECRET` (≥ 32 bytes) and dummy third-party keys are set in the test env. Nothing is read from `.env`.
- Uploads: each test records the files it creates under `server/uploads` and deletes them in `afterEach`.
- Factories (`tests/factories`): `superAdmin`, `plan`, `feature`, `restaurant` (owner + branch + settings), `manager`, `staff(role, perms)`, `category`, `menuItem`, `table` (with `qrToken`), `coupon`, `inventoryItem`, `order`, `supportThread`, plus `tokenFor(user)` and `superCookie()`.
- Scripts in `server/package.json`: `test`, `test:api` (integration only), `test:unit`, `test:coverage`.

## 3. Standard checks applied to every protected route

Unless a row says otherwise, each protected endpoint gets these:

| Code | Check | Expected |
|---|---|---|
| A1 | no token | 401 |
| A2 | malformed, expired or wrong-secret token | 401 |
| A3 | valid token for a deleted user | 401 |
| A4 | token of the wrong role (staff on owner route, owner token on super route, etc.) | 403 (401 for super routes, which only read the cookie) |
| A5 | suspended owner, or suspended/inactive staff | 403 / 401 |
| V1 | invalid ObjectId in a path param | 400 |
| V2 | missing or invalid required body fields | 400 |
| N1 | well-formed id that does not exist | 404 |
| T1 | **tenant isolation**: restaurant B's token on restaurant A's resource | 404 or 403, and A's data unchanged in the DB |
| T2 | **branch isolation**: a manager or staff member of branch 1 on branch 2 of the same owner | 403 or 404 |

## 4. Service → test cases

### 4.1 Health and infrastructure
| Endpoint | Cases |
|---|---|
| GET /api/v1/health | 200 `{status:'ok'}` |
| Global error handler | duplicate key → 409 with the field-specific message (email, phone, slug, tableNumber); ValidationError and CastError → 400; HttpError keeps its status; unknown error → 500 with a generic message (no stack leaked) |
| CORS (`config/cors.js`) | allowed origin echoed; a disallowed origin is refused |
| JSON body > 15 MB | 413 |

### 4.2 Admin auth — `/admin/auth` (20 routes)
| Endpoint | Cases |
|---|---|
| POST /signup, /signup/otp, /signup/verify, /signup/complete | happy path (OTP captured from the mocked mailer); wrong OTP; expired OTP; reused OTP; duplicate email or phone → 409; weak or missing password; skipping steps (complete before verify) |
| POST /login | correct credentials → token and user without the password hash; wrong password; unknown email; unverified email; suspended account; 429 after the limit |
| POST /verify-email, /resend-verification | valid or invalid code; resend for an unknown email does not reveal whether the account exists |
| POST /forgot-password, /reset-password | token issued; reset works once; reused or expired token; the old password stops working |
| POST /staff-login | PIN login for staff and manager; wrong PIN; inactive or suspended staff; staff of a suspended owner |
| POST /staff-forgot-pin, /staff-reset-pin | happy path and invalid code |
| PATCH /change-pin | needs a session; wrong current PIN; the new PIN works |
| POST /google, /google/mobile/start, /google/mobile/exchange; GET /google, /google/callback, GET /api/auth/google/callback | mocked Google: new user is created, existing user logs in, a client id not on the allow list is rejected; ticket single-use and expiry; redirect URL built correctly |
| POST /logout | clears the cookie |
| GET /me | returns the right shape for owner, manager and staff (permissions included); A1–A5 |

### 4.3 Onboarding — `/admin/onboarding` (owner only, 10 routes)
GET state and plans; PATCH restaurant, branch, manager, menu and theme (validation for each step); Razorpay order and verify (mocked; bad signature → 400; amount comes from the plan, not the client); POST /complete before the steps are done → 400; staff or manager token → 403.

### 4.4 Settings — `/admin/settings`
GET by any session; PATCH and reset by owner only (manager or staff → 403); appearance images (valid PNG data URL saved; bad MIME → 400; empty payload → 400); reset restores defaults; T1.

### 4.5 Branches and staff — `/admin/staff` (11 routes)
| Endpoint | Cases |
|---|---|
| POST /branches, PATCH /branches/:id/manager, DELETE /branches/:id | owner only; plan branch limit; duplicate manager email; deleting a branch cascades or blocks as coded; T1 |
| PATCH /branches/:branchId | owner any branch; manager only their own (T2) |
| GET /branches, GET /branches/:id/staff | `staff.view` allowed; a staff member without it → 403; T1, T2 |
| POST /branches/:id/staff | role default permissions applied; unknown permission keys stripped (`sanitizePermissions`); duplicate phone → 409; T2 |
| PATCH /:staffId, DELETE /:staffId, POST /bulk-delete | `staff.manage` required; bulk-delete ignores ids from another tenant (T1); a suspended staff member's token stops working |
| Unit | `staffPermissions.sanitizePermissions`, `ROLE_DEFAULT_PERMISSIONS` |

### 4.6 Menu — `/admin/menu` (16 routes)
Categories: list (staff with `menu.view`); create, update and delete by manager or owner; duplicate slug → 409; seed. Items: create with variants and customizations; image as data URL (saved file), remote URL (mocked fetch), bad data → 400; update availability; delete; bulk-delete (cross-tenant ids ignored). AI: image-search, generate-description, ai-models, ai-models/unlock (wrong PIN; 429 after the limit), extract-from-file, bulk-import — all with mocked OpenAI, Gemini and CSE; a missing API key → clear 4xx or 5xx. T1 on every id route.

### 4.7 Tables and QR — `/admin/tables` (13 routes)
List (`tables.manage`, `orders.view` or `orders.create`); create, bulk-create and bulk-delete; duplicate tableNumber → 409; a unique `qrToken` is generated; update and delete; branch geofence (lat/lng range validation), theme, splash (image upload), order-settings, qr-design (image upload); generate-ai (mocked); verify-location (inside or outside the radius). T1 and T2 on every branch route.

### 4.8 Orders — `/admin/orders` (8 routes)
GET / and /pos-context with permission matrix; POST /manual (prices recalculated server-side, coupon applied, an item from another tenant → 400 or 404, an unavailable item rejected); GET /customers (manager or owner only); PATCH /:id/status (valid transitions only, invalid → 400, kitchen allowed, a host without the permission → 403); PATCH /:id/verify-payment; PATCH /:id/discount (manager or cashier only; discount ≤ total). Each status change creates a notification (see 4.12). T1 and T2.

### 4.9 Coupons — `/admin/coupons`
CRUD by manager or owner; staff → 403; duplicate code in the same tenant → 409; the **same code in another tenant is allowed**; expiry, usage limit and minimum order validation; T1.

### 4.10 Inventory — `/admin/inventory` (23 routes)
Read routes with `inventory.view`, write routes with `inventory.update`. Items: create, bulk, update, delete; adjust (stock can't go below 0 unless the code allows it; a transaction is written); bulk-restock; stock-count; links and recipe-costs; auto-link and link-suggestions; shopping-list; dashboard; staff-cash-summary. Expenses: create, list, settle, delete; settle-salary and undo-salary (no double settle). T1 on every id; T2 for branch-scoped staff.

### 4.11 Dashboard, reports, support (admin)
- GET /admin/dashboard: totals match the seeded orders and exclude the other tenant's orders (T1); date-range params.
- GET /admin/reports: manager or owner only; aggregates correct; T1.
- /admin/support: GET thread, POST message (empty → 400), PATCH read; manager or owner only; the owner only ever sees their own thread (T1).

### 4.12 Notifications — `/admin/notifications` + `adminNotifications.service.js`
| Area | Cases |
|---|---|
| Routes | list (filtered to the caller's role and branch); mark one read; mark all read; another user's notification id → 404 (T1, T2); register and unregister push token (dedupe; token moved between users) |
| Unit: `resolveTargetRoles(branch, eventType)` | each event type → the expected roles, using the branch's settings |
| Unit: `emitOrderNotification` | creates Notification docs for the right roles and branch; calls Expo push only for tokens of the targeted users |
| Unit: `getActorRoleKey`, `getActorId` | owner, manager and staff requests |
| Unit: Expo dispatch and receipts (mocked fetch) | batching; `DeviceNotRegistered` receipt removes the token; network failure is logged, not thrown |
| Unit: `emitSupportReplyNotification` | notifies the owner of the thread |

### 4.13 Public customer API — `/public` (no auth; QR token is the credential)
| Endpoint | Cases |
|---|---|
| GET /menu/branch | missing token → 403; unknown token → 404; token + wrong branchId → 404; inactive branch → 404; returns only that branch's available items and never another tenant's; no secret fields (password, PINs, payment keys) |
| GET /menu/platform-features | shape |
| GET /orders/active | no sessionId → `{order:null}`; returns only this table and session's open order |
| POST /orders | happy path for takeaway and dine-in; dine-in without location → 403; outside the geofence → 403; geofence not set → 403; ordering paused → 403; **client-sent prices ignored** (tampered price is recalculated); unknown or other-tenant menuItemId → 400; unavailable item; empty cart; appending to an open session order; coupon applied |
| POST /orders/:id/submit-payment | screenshot upload saved; bad image → 400; another session's order → 403 or 404 |
| POST /orders/:id/cancel | allowed only in early statuses and only for the owning session |
| POST /orders/validate-coupon | valid, expired, wrong tenant, below minimum order |
| GET /app-version/check | semver comparison (force or optional update); 429 after the limit; unit tests for `utils/semver.js` |

### 4.14 Super admin — `/super-admin` (all `requireSuperAdmin` except auth)
| Module | Cases |
|---|---|
| auth: POST /signup, /login | signup requires the correct `SUPER_ADMIN_SIGNUP_PIN`; duplicate email; login sets the httpOnly cookie; a Bearer header alone is **not** accepted; 429 |
| dashboard | platform totals across all tenants |
| users (restaurants) | list with filters and pagination; GET one and overview; PATCH status (suspending blocks the owner's, manager's and staff tokens); profile; branch; subscription; DELETE (cascade removes every collection for that adminId and **nothing of other tenants**; audit log written) |
| act-as: /users/:id/act/{menu,tables,staff,inventory} | super cookie required; acts on that owner's data only; staff and inventory are read-only (non-GET → 405); every write creates an audit entry; an owner token cannot reach this route |
| features, plans | CRUD; duplicate key → 409; bulk features; deleting a plan that is in use |
| settings, ai-pin | get, create, update; set, get and clear the PIN (the stored PIN is never returned in plain text, if hashed) |
| app-releases | CRUD; semver validation |
| audit-logs | list, filter, export (CSV headers), get one |
| support | contact; notifications (read and read-all); threads list, get, reply (notifies the owner), status change |

### 4.15 Unit-only targets
`utils/http.js` (assertObjectId, HttpError), `utils/semver.js`, `services/billing.service.js` (totals, tax, discount rounding), `menuPricing.js`-equivalent server pricing, `upload.service.js` (MIME allow list, path-traversal folder rejected, empty payload), `localFoodImages.service.js`, `premiumAi.service.js` (prompt building and response parsing, with mocked fetch), `support.service.js`, `superAccountDeletion.service.js`, `superRestaurantOverview.service.js`.

## 5. Tenant isolation matrix (dedicated suite `tests/api/tenantIsolation.test.js`)

Seed restaurant A (owner, manager, staff, branches A1 and A2) and restaurant B. For **every** id-bearing admin route (menu items and categories, tables, branches, staff, coupons, orders, inventory items and expenses, notifications, support), call it as B's owner on A's id with GET, PATCH and DELETE → expect 403 or 404 and that A's document is unchanged in the DB. Also call it as A's branch-A1 staff on an A2 resource (T2). The suite is driven by a route table, so a new route added later only needs one row.

## 6. E2E plan (Phase 3, Playwright at `/e2e`)

`playwright.config.js` starts mongodb-memory-server, then a seed script, then the server on :3019 with that URI, then each frontend with its API URL pointed at :3019 (env vars and CLI flags only). Files:
- `e2e/super.spec.ts`: login (bad and good), dashboard, restaurants list → overview → suspend or activate, plans CRUD, features CRUD, app releases, settings and AI PIN, support reply, audit log entry visible, act-as setup (add a menu item).
- `e2e/admin.spec.ts`: login (owner, staff PIN), signup → onboarding wizard (Razorpay mocked through Playwright route interception), menu category and item CRUD with an image, tables and QR, take order (POS) → order status flow, coupons, inventory adjust, staff create → staff login sees only the permitted nav, reports, support message, settings, logout. Permission check: a kitchen staff member can't open /staff.
- `e2e/customer.spec.ts`: missing QR → QR-missing state; open the menu via `?branch=&token=` → add to cart → checkout takeaway → active order panel → cancel; dine-in with mocked geolocation inside and outside the fence; coupon.
- `e2e/landing.spec.ts`: every page renders (home, contact, privacy, terms, refund, cookie, acceptable-use), no console errors, CTA links point to admin /login and /signup, SEO meta present.

`data-testid` attributes: none exist today (0 files). I will add them only to elements the specs need (login forms, nav links, primary buttons, table rows, cart). These are attribute-only changes, and every file touched will be listed in the Phase 3 summary.

## 7. Issues already visible from reading the code (to confirm in Phase 4/5)
1. The customer Vite proxy targets `localhost:3000`, but the server runs on 3009 and `customer/` has no `.env`, so the customer app can't reach the API in local dev unless `VITE_API_URL` is set (`customer/vite.config.js:10`).
2. Admin and super have no fixed Vite port, so whichever starts first takes 5173. `ADMIN_CLIENT_URL` and the landing page's admin link assume admin is on 5174.
3. Uploads always write to `server/uploads` (no env override), so tests have to clean up after themselves.

## 7a. Outcome (Phase 5)
- **Tests:** 729 API and unit tests (Vitest) and 56 E2E tests (Playwright). See `docs/BUG_REPORT.md` for the final summary.
- **Issue 1** (customer proxy) became BUG-001, now fixed.
- **Issue 2** (ports): E2E uses fixed ports 5183–5185, 3100, 3019 and 3020, so it never collides with dev servers.
- **Issue 3** (uploads): the E2E harness deletes the upload folders of every restaurant in its throwaway database (`POST /cleanup` from `globalTeardown`).
- **How to run:**
  - `cd server && npm test`; coverage with `npm run test:coverage`.
  - `cd e2e && npx playwright test`, which starts everything itself.
  - CI runs both via `.github/workflows/test.yml`.

## 8. Approximate size
About 172 HTTP endpoints. Estimate: about 650 API and unit tests, about 40 E2E tests. Coverage target for `server/src`: 80% lines.
