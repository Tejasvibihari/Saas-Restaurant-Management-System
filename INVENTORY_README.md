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
