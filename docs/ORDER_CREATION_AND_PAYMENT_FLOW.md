# QR Order Creation, Session & Payment System — Architecture & Flow

## 1. Overview
This document describes the end-to-end customer QR ordering, device session persistence, payment modes (Pay at Desk, Manual UPI Deep Link + Screenshot Verification, and upcoming Razorpay), role-based notification routing, and Web Push notification system.

---

## 2. Architecture Diagram

```
Customer Device (QR Scan)
   │
   ├─► GET /api/v1/public/menu/branch?branchId=...&token=...
   │      └─ Validates QR token -> returns branch theme, splashScreen, orderSettings, categories, items
   │
   ├─► GET /api/v1/public/orders/active?token=...&sessionId=...
   │      └─ Restores active open order if customer re-scans QR on same device
   │
   ├─► POST /api/v1/public/orders
   │      ├─ Re-validates MenuItem prices, variants, offers & customizations in MongoDB
   │      ├─ Appends items if open session order exists, else creates new Order
   │      └─ Emits notification -> targetRoles = branch.orderSettings.notifications.orderCreatedRoles
   │
   └─► POST /api/v1/public/orders/:orderId/submit-payment   (Manual UPI mode)
          ├─ Saves payment screenshot to uploads/admin/payments/
          ├─ Marks paymentStatus = "verification_pending"
          └─ Emits notification -> targetRoles = branch.orderSettings.notifications.paymentRoles
                                   (Cook/Kitchen excluded by default)

Admin / Branch Manager / Staff Panel
   │
   ├─► NotificationMenu (polls GET /api/v1/admin/notifications every 8s)
   │      ├─ Filters by actor branchId & actor role (owner | branch_manager | kitchen | waiter | cashier)
   │      └─ Triggers browser Web Push Notification (Notification API)
   │
   └─► OrdersPage (/orders)
          ├─ Progresses order status: placed -> preparing -> ready -> served -> completed
          ├─ Views customer UPI screenshot & confirms/rejects payment
          └─ Completing & confirming payment sets sessionClosed = true
```

---

## 3. Device Session Lifecycle

1. **QR Scan & Session Creation:**
   - When a customer scans a table/takeaway QR (`/menu?branch=...&type=...&table=...&token=...`), `useBranchMenu` creates/reads a persistent `sessionId` in `localStorage` (`rms_qr_session_<token>`).
2. **Active Order Recovery & Add-ons:**
   - If the customer closes the tab or scans the same QR code again with the same device while an order is still open (`sessionClosed: false`, `status` not `completed`/`cancelled`), the app loads `activeOrder`, displays a live status stepper (`Placed -> Preparing -> Ready -> Served -> Completed`), and lets the customer **Add More Items** to the same order.
3. **Session Closure:**
   - When the order is marked `completed` (or `cancelled`) and payment is confirmed (`paymentStatus: 'paid'`), `sessionClosed` becomes `true`.
   - The next scan or clicking **New Order** rotates `sessionId` and starts a fresh order session.

---

## 4. Payment Modes (Configurable per Branch)

Configured in **Admin → Branch Settings → Order & Payment** (`PATCH /api/v1/admin/tables/branches/:branchId/order-settings`):

| Mode | Key | Behavior |
| :--- | :--- | :--- |
| **Order Booking Only (Pay at Desk)** | `pay_at_desk` | Customer places order from QR; settles bill at the manager/cashier desk after eating. |
| **Manual UPI App Link** | `manual_upi` | Customer taps **Google Pay** (`tez://upi/pay`), **PhonePe** (`phonepe://pay`), **Paytm** (`paytmmp://pay`), or **Any UPI App** (`upi://pay`) prefilled with merchant `upiId`, `upiMerchantName`, `amount`, and `orderNumber`. After paying, customer uploads screenshot (+ optional UTR). Manager/Waiter/Cashier verifies in **Orders** and clicks **Confirm Paid**. |
| **Razorpay Online** | `razorpay` | Reserved slot for upcoming Razorpay gateway integration. |

---

## 5. Role-Based Notification Routing & Web Push

Each branch stores `orderSettings.notifications` in `Branch`:
- `orderCreatedRoles` (default: `['owner', 'branch_manager', 'kitchen', 'waiter']`)
- `orderCancelledRoles` (default: `['owner', 'branch_manager', 'kitchen', 'waiter']`)
- `paymentRoles` (default: `['owner', 'branch_manager', 'cashier', 'waiter']`) — **Cook (`kitchen`) is excluded by default** so kitchen staff only see order booking, add-on, and cancellation alerts.

`GET /api/v1/admin/notifications` filters notifications by:
1. `adminId`
2. `branchId` (locked to the user's branch for `branch_manager` and `staff`)
3. `targetRoles` matching the signed-in actor's role (`owner`, `branch_manager`, `kitchen`, `waiter`, `cashier`, etc.).

`NotificationMenu.jsx` polls every 8 seconds and triggers browser **Web Push Notifications** (`window.Notification`) when permission is granted (ready to be paired with mobile push tokens later).
