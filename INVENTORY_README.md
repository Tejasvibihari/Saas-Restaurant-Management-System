# Inventory Management System

A scalable, per-branch inventory and stock-ledger system for the SaaS Restaurant Management System. It tracks raw ingredients and supplies per branch, records every stock change in an immutable audit ledger, automatically deducts/restores stock on orders, triggers low-stock alerts, and provides usage and valuation reports with CSV export.

---

## 1. Architecture & Data Models

### `InventoryItem` (`inventory_items` collection)
Defined in `server/src/models/admin/inventoryItem.model.js`.

Represents a single stock-keeping unit scoped to an organization (`adminId`) and a specific branch (`branchId`).

| Field | Type | Description |
| --- | --- | --- |
| `adminId` | `ObjectId` | Tenant / Admin owner |
| `branchId` | `ObjectId` | Branch that holds this stock |
| `name` | `String` | Item name (e.g. `Basmati Rice`, `Paneer`) |
| `sku` | `String` | Optional SKU / internal code |
| `category` | `String` | Category from `INVENTORY_CATEGORIES` |
| `unit` | `String` | Unit of measure from `INVENTORY_UNITS` |
| `currentStock` | `Number` | Current available quantity (clamped `>= 0`) |
| `minStock` | `Number` | Reorder threshold for low-stock alerts |
| `costPerUnit` | `Number` | Unit cost used for valuation & usage cost |
| `supplierName` | `String` | Optional supplier name |
| `supplierPhone` | `String` | Optional supplier contact |
| `lastRestockedAt` | `Date` | Timestamp of the most recent restock |

---

### `InventoryTransaction` (`inventory_transactions` collection)
Defined in `server/src/models/admin/inventoryTransaction.model.js`.

An **immutable audit ledger** recording every change to `InventoryItem.currentStock`.

| Field | Type | Description |
| --- | --- | --- |
| `adminId` | `ObjectId` | Tenant / Admin owner |
| `branchId` | `ObjectId` | Branch where the movement occurred |
| `inventoryItemId` | `ObjectId` | Reference to `InventoryItem` |
| `type` | `String` | One of: `restock`, `usage`, `wastage`, `adjustment`, `order_deduction`, `order_restore` |
| `quantityDelta` | `Number` | Signed change in stock (`+` for additions/restores, `-` for deductions/usage/wastage) |
| `previousStock` | `Number` | Stock quantity before the movement |
| `newStock` | `Number` | Stock quantity after the movement |
| `unitCost` | `Number` | Cost per unit at the time of movement |
| `totalCost` | `Number` | Total cost impact of the movement |
| `orderId` | `ObjectId` | Linked order ID (for `order_deduction` and `order_restore`) |
| `note` | `String` | Reason or reference note |
| `performedByName` | `String` | User or system actor name |

---

### `MenuItem.ingredients` (Recipe Mapping)
Defined in `server/src/models/admin/menuItem.model.js`.

Each `MenuItem` supports an optional `ingredients` array linking menu dishes to inventory items:

| Field | Type | Description |
| --- | --- | --- |
| `inventoryItemId` | `ObjectId` | Target `InventoryItem` to deduct/restore |
| `name` | `String` | Ingredient display name |
| `quantityPerUnit` | `Number` | Quantity consumed per 1 unit of the menu item |
| `unit` | `String` | Unit of the ingredient |

---

## 2. How Consistency Is Guaranteed

1. **Single Source of Truth + Immutable Ledger**:
   Every stock mutation (`createInventoryItem` initial stock, manual `adjustInventoryStock`, `deductInventoryForOrder`, and `restoreInventoryForOrder`) writes a corresponding `InventoryTransaction` row with exact `previousStock` and `newStock` snapshots. Current stock is never silently overwritten without a ledger trail.
2. **Non-Negative Stock Clamping**:
   Deductions clamp `newStock` so `currentStock` never drops below `0`, while recording the exact `previousStock -> newStock` delta in the ledger.
3. **Order Lifecycle Integration**:
   - **Order Creation / Update** (`server/src/modules/public/publicOrders.routes.js`): Calls `deductInventoryForOrder(order, normalizedItems)`, deducting `quantityPerUnit * orderedQuantity` for each mapped ingredient and logging `order_deduction` transactions.
   - **Order Cancellation** (`server/src/modules/admin/orders/adminOrders.service.js`): When an order status transitions to `'cancelled'`, calls `restoreInventoryForOrder(order)`, restoring deducted quantities and logging `order_restore` transactions.
4. **Low-Stock Alert Governance**:
   When a deduction or adjustment brings `currentStock <= minStock`, `adminInventory.service.js` emits a `low_inventory` notification — gated by `AdminSetting.notifications.events.lowInventory` so alerts respect tenant notification preferences.
5. **Strict Tenant, Branch & Permission Isolation**:
   - All queries and mutations are scoped by `adminId` and `branchId`.
   - Routes require an authenticated session (`requireSession`) and granular permissions (`inventory.view` for reads, `inventory.update` for writes/adjustments/deletes) via `requirePermission('inventory.view', 'inventory.update')`.

---

## 3. API Endpoints

Mounted at `/api/v1/admin/inventory` in `server/src/routes/index.js` (`server/src/modules/admin/inventory/adminInventory.routes.js`).

| Method | Endpoint | Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/inventory` | `inventory.view` | Returns inventory overview, items, and KPIs (supports branch & filters) |
| `GET` | `/api/v1/admin/inventory/transactions` | `inventory.view` | Returns ledger transactions and 30-day `usageSummary` |
| `POST` | `/api/v1/admin/inventory` | `inventory.update` | Creates a new inventory item (and initial ledger entry if stocked) |
| `PATCH` | `/api/v1/admin/inventory/:id` | `inventory.update` | Updates item metadata (`name`, `sku`, `category`, `unit`, `minStock`, `costPerUnit`, supplier info) |
| `POST` | `/api/v1/admin/inventory/:id/adjust` | `inventory.update` | Applies `restock`, `usage`, `wastage`, or `adjustment` with ledger entry |
| `DELETE` | `/api/v1/admin/inventory/:id` | `inventory.update` | Deletes an inventory item |

---

## 4. Admin UI (`/inventory`)

Implemented in `admin/src/features/inventory/pages/InventoryPage.jsx` and mounted at `"/inventory"` in `admin/src/App.jsx`.

- **KPI Summary Cards**: `Total Stock Items`, `Low Stock Alerts`, `Out of Stock`, and `Inventory Valuation`.
- **Branch Selector & Filters**: Filter by branch, search query, category, and low-stock status.
- **3 Workspace Tabs**:
  1. **Stock Items**: View current stock levels, reorder thresholds, unit costs, suppliers, and trigger Add/Edit or Restock/Use/Waste/Adjust modals.
  2. **Stock Ledger**: Inspect the chronological `InventoryTransaction` audit trail (`previousStock -> newStock`, `quantityDelta`, `type`, `performedByName`, `note`).
  3. **Usage & Valuation Report**: Review 30-day consumption/usage summaries, stock valuation, and export data as **CSV**.

---

## 5. Data Cleanup Support

`server/src/seeds/clearAdminData.js` includes `InventoryItem` and `InventoryTransaction` cleanup targets when resetting admin seed data.

---

## 6. Redesign (v2): simple for everyone, smarter automation

### What staff see (Admin → Stock)
Six tabs with big buttons and plain words:

| Tab | Purpose |
| --- | --- |
| **My stock** | Card per item with a big **Add** / **Use** button, a colour stock bar, "~N days left", and a badge showing whether it auto-reduces with orders. Sorted "needs attention first". Filter by type (Ingredients / Packed items / Supplies) and category. |
| **To buy** | Auto-built shopping list (finished, below alert level, or will finish in ~3 days), grouped by supplier, with suggested quantities. **Copy list**, **WhatsApp**, and **I bought the ticked items** (bulk restock). |
| **Daily count** | Type what is on the shelf; differences are saved as `stock_count` ledger rows. |
| **Dish cost** | Cost per plate, profit, food-cost %, and "plates left" for every linked dish. |
| **History** | Day-grouped timeline, filters, today's bought / used / wasted value, 30-day usage table, CSV download. |
| **Staff cash** | Unchanged feature (advances / petty cash), redesigned UI. |

Adding an item is a 3-step wizard; the item name auto-fills type, category, unit and pack size ("Water 1L" → Packed item, Beverages, pkt, 1 L). **Quick add** creates common restaurant items in one tap.

### Linking stock ↔ menu
* **From the stock item**: `⋯ → Link to menu dishes` lists every dish of the branch; tick a dish, set the amount per plate, and optionally restrict it to a size/variant or add-on.
* **Smart link**: matches packed items to dishes by name and size (`Water Bottle 1L` → `Mineral Water · 1 Litre`) and links them in one tap.
* The Menu form's existing "Inventory Auto-Deduction" section still works; both edit the same `MenuItem.ingredients`.

### New automation
| Rule | Where |
| --- | --- |
| Staff POS orders now deduct stock (previously the call had the wrong signature and never ran). | `adminOrders.service.js` |
| Combo deals without their own recipe deduct the stock of the dishes inside them. | `expandOrderLines` |
| A dish linked to another branch's item falls back to the same-named item in the ordering branch. | `deductInventoryForOrder` |
| **Auto hide / show dishes**: when a required item can't cover one plate, the dish is marked unavailable (`autoDisabledByInventory: true`) and a notification is sent; it is re-enabled automatically after restock. Dishes switched off by hand are never touched. Per-item toggle: `autoToggleMenu`. | `syncMenuAvailability` |
| Stock changes are atomic (`$inc` with a conditional floor at 0) so simultaneous orders never overwrite each other. | `moveStock` |
| Cancel restores stock only once per order. | `restoreInventoryForOrder` |
| Low-stock alert fires when an item crosses its alert level or finishes (not on every order). `low_inventory` was added to the Notification enum. Previously alerts failed silently. | `maybeNotifyLowStock` |
| Average daily usage (14 days) → `daysLeft` and `suggestedBuy` (fills to `parLevel` or ~1 week of usage). | `getUsageStats`, `buildSuggestion` |
| Deleting an item is a soft delete (history kept) and unlinks it from dishes. | `deleteInventoryItem` |

### New fields
* `InventoryItem`: `itemType` (`ingredient` \| `packaged` \| `supply`), `parLevel`, `autoToggleMenu`, `expiresAt`.
* `MenuItem`: `autoDisabledByInventory`.
* `InventoryTransaction.type`: adds `stock_count`.

### New endpoints (`/api/v1/admin/inventory`)
| Method | Path | Permission | Purpose |
| --- | --- | --- | --- |
| GET | `/shopping-list` | view | Items to buy, grouped by supplier |
| GET | `/recipe-costs` | view | Cost, profit and plates left per linked dish |
| GET | `/link-suggestions` | view | Smart-link matches |
| POST | `/auto-link` | update | Apply chosen matches |
| POST | `/bulk` | update | Create many items (Quick add) |
| POST | `/bulk-restock` | update | "I bought these" |
| POST | `/stock-count` | update | Daily count |
| GET | `/:id/links` | view | Dishes and how they use this item |
| PUT | `/:id/links` | update | Replace this item's dish links |

`GET /` items now also include `avgDailyUsage`, `daysLeft`, `suggestedBuy`, `linkedDishes`, `linkedDishCount`, `isExpired`, `isExpiringSoon`; `summary` adds `expiringCount`, `linkedCount`, `unlinkedPackagedCount`, `runningOutSoonCount`. `GET /transactions` accepts `itemId`, `days`, `limit` and returns `today` totals.

---

## 7. Inventory Dashboard (`/inventory-dashboard`)

Its own sidebar entry, **Overview → Inventory Dashboard**, visible to anyone with `inventory.view` or `inventory.update`. Page: `admin/src/features/inventory/pages/InventoryDashboardPage.jsx`. Owners get a branch switcher (main branch / any branch / all branches combined).

**Period filter:** Today (hourly) · Last 7 days · This month · Last month · This year (monthly) · Custom date range. Buckets are computed in the viewer's time zone (`tz` query param, default `Asia/Kolkata`).

| Widget | Chart type |
| --- | --- |
| KPIs: bought, used/sold, wasted (+ waste %), stock value, need-to-buy, staff cash given | Stat cards |
| Stock in vs. out | Grouped bar chart (bought / used / wasted per hour, day or month) |
| By category (switch: used / bought / in stock) | Donut |
| Stock health (in stock / low / finished) + low items | Donut + badges |
| Most used items, most wasted | Horizontal bar ranking |
| Where stock went (sold with orders / used / wasted / count shortfall) | Donut |
| Staff cash given over time | Area line chart |
| Staff cash & salary deduction | Table (also on Stock → Staff cash) |

### Staff cash → salary deduction
For every staff member: **taken today**, **taken this month**, **taken last month**, **still to deduct**, and what was already cut from this/last month's salary.

**Deduct from salary** button opens a dialog:
1. Pick the salary month (defaults to last month during the first 10 days).
2. Choose: cash taken *up to the end of that month* or *everything pending*.
3. Optionally type the salary to see **pay in hand = salary − deduction**.

Records become `status: settled`, `settlementMethod: salary_deduction`, `salaryMonth: "YYYY-MM"` and show "Cut from Nov 2026 salary". The green badge undoes it. "Cash returned" settles a single record as `cash_returned`.

New `InventoryExpense` fields: `settlementMethod` (`''` \| `cash_returned` \| `salary_deduction`), `salaryMonth`.

| Method | Path | Permission | Purpose |
| --- | --- | --- | --- |
| GET | `/dashboard?from&to&granularity&tz&branchId\|scope=all` | view | All dashboard data |
| GET | `/staff-cash-summary?tz&branchId\|scope=all` | view | Per-staff today / this month / last month / pending |
| POST | `/expenses/settle-salary` | update | `{ branchId, staffId\|staffName, salaryMonth, include: "upto_month"\|"all", tz }` |
| POST | `/expenses/undo-salary` | update | `{ branchId, staffId\|staffName, salaryMonth }` |
| PATCH | `/expenses/:id/settle` | update | Now accepts `{ method: "cash_returned"\|"salary_deduction", salaryMonth }` |
