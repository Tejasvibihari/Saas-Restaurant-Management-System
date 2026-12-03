/**
 * Single source of truth for Branch Staff roles and granular permissions.
 * Admin and Branch Managers can customize these per staff member.
 */

export const STAFF_PERMISSION_CATALOG = [
    { key: 'orders.view', label: 'View orders', group: 'Orders' },
    { key: 'orders.create', label: 'Create / take orders', group: 'Orders' },
    { key: 'orders.update_status', label: 'Update order status', group: 'Orders' },
    { key: 'kitchen.kds', label: 'Kitchen Display (KDS)', group: 'Kitchen' },
    { key: 'tables.manage', label: 'Manage tables & seating', group: 'Floor' },
    { key: 'menu.view', label: 'View menu', group: 'Menu' },
    { key: 'menu.availability', label: 'Toggle dish stock', group: 'Menu' },
    { key: 'billing.collect', label: 'Collect payments & bills', group: 'Billing' },
    { key: 'inventory.view', label: 'View inventory', group: 'Inventory' },
    { key: 'inventory.update', label: 'Update stock levels', group: 'Inventory' },
    { key: 'staff.view', label: 'View branch staff', group: 'Staff' },
    { key: 'staff.manage', label: 'Manage branch staff', group: 'Staff' },
]

export const VALID_PERMISSION_KEYS = new Set(
    STAFF_PERMISSION_CATALOG.map((p) => p.key),
)

export const ROLE_DEFAULT_PERMISSIONS = {
    kitchen: [
        'orders.view',
        'orders.update_status',
        'kitchen.kds',
        'menu.view',
        'menu.availability',
        'inventory.view',
    ],
    waiter: [
        'orders.view',
        'orders.create',
        'orders.update_status',
        'tables.manage',
        'menu.view',
    ],
    cashier: [
        'orders.view',
        'orders.create',
        'billing.collect',
        'tables.manage',
        'menu.view',
    ],
    delivery: ['orders.view', 'orders.update_status'],
    host: ['tables.manage', 'orders.view', 'menu.view'],
    other: ['orders.view', 'menu.view'],
}

export function sanitizePermissions(role, rawPermissions) {
    if (!Array.isArray(rawPermissions)) {
        return [...(ROLE_DEFAULT_PERMISSIONS[role] ?? ROLE_DEFAULT_PERMISSIONS.other)]
    }
    return [...new Set(rawPermissions.filter((key) => VALID_PERMISSION_KEYS.has(key)))]
}
