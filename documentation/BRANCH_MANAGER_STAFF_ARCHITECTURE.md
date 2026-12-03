# Branch, Manager & Staff Permissions Architecture

This document describes how **Branches**, **Branch Managers**, and **Branch-Scoped Staff & Permissions** work in the SaaS Restaurant Management System.

---

## 1. Branch & Manager Ownership Rules

1. **Single-Branch Restaurant (1 Branch)**
   - The Restaurant Owner (`Admin`) can manage their branch directly from their owner account (`managerType: "owner"`, `managerId: null`).
   - No separate `BranchManager` account is required.

2. **Multi-Branch Restaurant (2 or more Branches)**
   - **1-to-1 Manager Rule**: Every manager (including the Owner) can manage **at most one branch**.
   - **Mixed Management Allowed**:
     - Example: **Branch 1** is managed by the **Owner** (`managerType: "owner"`), while **Branch 2** is managed by an **Assigned Manager** (`managerType: "assigned"`).
   - When the Owner already manages a branch and creates a 2nd (or Nth) branch, the system enforces assigning a dedicated `BranchManager` (`name` + unique `email` or `phone`).
   - An existing `BranchManager` assigned to one branch cannot be assigned to another branch simultaneously.
   - A restaurant must always keep **at least 1 branch** (the last remaining branch cannot be deleted).

3. **Plan Limits**
   - `createBranch` checks the admin's subscription entitlement `max_branches` (if configured).
   - `createBranchStaff` checks `max_staff` (if configured).

---

## 2. Branch-Scoped Staff

- Every `BranchStaff` document is scoped to both `adminId` (Owner) and `branchId` (specific physical branch).
- Example: **Main Branch** can have 5 staff members while **Branch 2** has 3 staff members, each managed independently.
- Both the **Owner (Admin)** and the branch's **Manager** can create staff and customize permissions for that branch.

### Supported Staff Roles (`STAFF_ROLES`)
| Role | Typical Title | Default Permissions |
| :--- | :--- | :--- |
| `kitchen` | Cook / Chef | `orders.view`, `orders.update_status`, `kitchen.kds`, `menu.view`, `menu.availability`, `inventory.view` |
| `waiter` | Waiter / Server | `orders.view`, `orders.create`, `orders.update_status`, `tables.manage`, `menu.view` |
| `cashier` | Cashier / Billing | `orders.view`, `orders.create`, `billing.collect`, `tables.manage`, `menu.view` |
| `delivery` | Delivery Rider | `orders.view`, `orders.update_status` |
| `host` | Host / Reception | `tables.manage`, `orders.view`, `menu.view` |
| `other` | General Staff | `orders.view`, `menu.view` |

---

## 3. Granular Permission Catalog

When creating or editing a staff member, selecting a role pre-fills its default permissions. Admin/Manager can then toggle any permission individually:

| Permission Key | Label | Group |
| :--- | :--- | :--- |
| `orders.view` | View orders | Orders |
| `orders.create` | Create / take orders | Orders |
| `orders.update_status` | Update order status | Orders |
| `kitchen.kds` | Kitchen Display (KDS) | Kitchen |
| `tables.manage` | Manage tables & seating | Floor |
| `menu.view` | View menu | Menu |
| `menu.availability` | Toggle dish stock | Menu |
| `billing.collect` | Collect payments & bills | Billing |
| `inventory.view` | View inventory | Inventory |
| `inventory.update` | Update stock levels | Inventory |
| `staff.view` | View branch staff | Staff |
| `staff.manage` | Manage branch staff | Staff |

---

## 4. Backend API Endpoints (`/api/v1/admin/staff`)

All endpoints require `requireAdmin` authentication.

### Branches & Managers
- `GET /api/v1/admin/staff/branches` — Lists all branches with manager summary, per-branch `staffCount`, and role/permission metadata.
- `POST /api/v1/admin/staff/branches` — Creates a new branch (enforces 1-branch-per-manager rule and `max_branches` limit).
- `PATCH /api/v1/admin/staff/branches/:branchId/manager` — Assigns or changes a branch's manager (`owner` or `assigned`).
- `DELETE /api/v1/admin/staff/branches/:branchId` — Deletes a branch (blocked if it is the last branch) and cleans up its manager/staff.

### Branch Staff
- `GET /api/v1/admin/staff/branches/:branchId/staff` — Lists staff for a specific branch (supports `search`, `role`, `status`).
- `POST /api/v1/admin/staff/branches/:branchId/staff` — Creates a staff member in that branch with role-default or customized `permissions`.
- `PATCH /api/v1/admin/staff/:staffId` — Updates staff profile, role, status, or granular `permissions`.
- `DELETE /api/v1/admin/staff/:staffId` — Removes a staff member.
- `POST /api/v1/admin/staff/bulk-delete` — Removes multiple selected staff members (`{ staffIds: [...] }`).

---

## 5. Key Source Files

- **Server Models**:
  - `server/src/models/admin/branch.model.js`
  - `server/src/models/admin/branchManager.model.js`
  - `server/src/models/admin/branchStaff.model.js`
- **Server Staff & Branch Module**:
  - `server/src/modules/admin/staff/staffPermissions.js`
  - `server/src/modules/admin/staff/adminStaff.service.js`
  - `server/src/modules/admin/staff/adminStaff.controller.js`
  - `server/src/modules/admin/staff/adminStaff.routes.js`
- **Admin Frontend**:
  - `admin/src/features/staff/hooks/useStaff.js`
  - `admin/src/features/staff/pages/StaffPage.jsx`
  - `admin/src/features/staff/components/BranchFormModal.jsx`
  - `admin/src/features/staff/components/BranchManagerModal.jsx`
  - `admin/src/features/staff/components/StaffFormModal.jsx`
  - `admin/src/features/staff/components/StaffCard.jsx`
