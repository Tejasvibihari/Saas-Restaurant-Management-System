/**
 * Fixed E2E data, created once in the in-memory database (see server.mjs). Specs read it from GET :3020/seed.
 * Reuses the API-test factories in server/tests/helpers/factories.js.
 */
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const PASSWORD = 'Str0ngPass!word'
export const STAFF_PIN = '135790'
export const SUPER_PIN = '4321'
export const GEO = { enabled: true, latitude: 12.9716, longitude: 77.5946, radiusMeters: 100 }

export async function seed(serverDir) {
    const f = await import(pathToFileURL(path.join(serverDir, 'tests/helpers/factories.js')).href)

    const { superAdmin } = await f.createSuperAdmin({
        password: PASSWORD,
        pin: SUPER_PIN,
        fields: { name: 'Platform Admin', email: 'super@e2e.test' },
    })
    const plan = await f.createPlan({ name: 'Starter', slug: 'starter', priceMonthly: 0 })
    const feature = await f.createFeature({ key: 'kitchen_display', name: 'Kitchen display' })
    // Paid plan for the onboarding payment test (Razorpay is faked by support/server.mjs).
    const proPlan = await f.createPlan({
        name: 'Pro',
        slug: 'pro',
        description: 'Everything in Starter plus the kitchen display.',
        pricing: { monthly: 499, yearly: 4990, currency: 'INR' },
        features: [{ feature: feature._id, enabled: true }],
    })

    // Main restaurant: owner, geo-fenced branch, menu, dine-in + takeaway QR, staff, coupon, inventory.
    const main = await f.createRestaurant({
        email: 'owner@e2e.test',
        password: PASSWORD,
        name: 'Asha Owner',
        restaurantName: 'Spice Route',
        branch: { name: 'Main Branch', geofence: GEO },
    })
    const category = await f.createCategory(main.admin, { name: 'Starters' })
    const paneer = await f.createMenuItem(main.admin, {
        branchId: main.branch._id,
        categoryId: category._id,
        category: category.name,
        name: 'Paneer Tikka',
        price: 200,
    })
    const naan = await f.createMenuItem(main.admin, {
        branchId: main.branch._id,
        categoryId: category._id,
        category: category.name,
        name: 'Butter Naan',
        price: 50,
    })
    const table = await f.createTable(main.admin, main.branch, { tableNumber: 'T1', area: 'Main Hall', capacity: 4 })
    const takeaway = await f.createTable(main.admin, main.branch, { tableNumber: 'TAKEAWAY', orderType: 'takeaway' })
    const table2 = await f.createTable(main.admin, main.branch, { tableNumber: 'T2', area: 'Patio', capacity: 2 }) // customer specs only
    const kitchen = await f.createStaff(main.admin, main.branch, { role: 'kitchen', name: 'Kiran Kitchen', phone: '9811100001', pin: STAFF_PIN })
    const cashier = await f.createStaff(main.admin, main.branch, { role: 'cashier', name: 'Chetan Cashier', phone: '9811100002', pin: STAFF_PIN })
    const coupon = await f.createCoupon(main.admin, { code: 'WELCOME10', title: 'Welcome offer', discountType: 'percentage', discountValue: 10 })
    const rice = await f.createInventoryItem(main.admin, main.branch, { name: 'Basmati Rice', unit: 'kg', currentStock: 20, minStock: 5 })

    // A second restaurant for the super-admin suspend / activate flow.
    const other = await f.createRestaurant({ email: 'other@e2e.test', password: PASSWORD, restaurantName: 'Dosa Hut' })
    const SupportThread = (await import(pathToFileURL(path.join(serverDir, 'src/models/support/supportThread.model.js')).href)).default
    await SupportThread.create({
        adminId: other.admin._id,
        restaurantName: 'Dosa Hut',
        adminName: 'Owner',
        adminEmail: 'other@e2e.test',
        unreadBySuperAdmin: 1,
        lastMessageText: 'Our QR codes print blurry, can you help?',
        lastSender: 'admin',
        messages: [{ senderType: 'admin', senderName: 'Owner', text: 'Our QR codes print blurry, can you help?' }],
    })

    const id = (doc) => String(doc._id)
    return {
        password: PASSWORD,
        staffPin: STAFF_PIN,
        superPin: SUPER_PIN,
        geo: GEO,
        superAdmin: { id: id(superAdmin), email: 'super@e2e.test' },
        plan: { id: id(plan), name: 'Starter' },
        proPlan: { id: id(proPlan), name: 'Pro', monthly: 499 },
        feature: { id: id(feature), key: feature.key },
        main: {
            adminId: id(main.admin),
            email: 'owner@e2e.test',
            restaurantName: 'Spice Route',
            branchId: id(main.branch),
            category: { id: id(category), name: 'Starters' },
            items: { paneer: { id: id(paneer), name: 'Paneer Tikka', price: 200 }, naan: { id: id(naan), name: 'Butter Naan', price: 50 } },
            table: { id: id(table), number: 'T1', qrToken: table.qrToken },
            takeaway: { id: id(takeaway), qrToken: takeaway.qrToken },
            table2: { id: id(table2), number: 'T2', qrToken: table2.qrToken },
            kitchen: { id: id(kitchen.staff), phone: '9811100001' },
            cashier: { id: id(cashier.staff), phone: '9811100002' },
            coupon: { id: id(coupon), code: 'WELCOME10' },
            inventory: { id: id(rice), name: 'Basmati Rice' },
        },
        other: { adminId: id(other.admin), branchId: id(other.branch), email: 'other@e2e.test', restaurantName: 'Dosa Hut' },
    }
}
