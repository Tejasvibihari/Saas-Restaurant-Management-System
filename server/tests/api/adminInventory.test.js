import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import InventoryExpense from '../../src/models/admin/inventoryExpense.model.js'
import InventoryItem from '../../src/models/admin/inventoryItem.model.js'
import InventoryTransaction from '../../src/models/admin/inventoryTransaction.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import Notification from '../../src/models/admin/notification.model.js'
import { convertToItemUnits } from '../../src/modules/admin/inventory/adminInventory.service.js'
import { anon, asUser } from '../helpers/api.js'
import { createBranch, createInventoryItem, createManager, createMenuItem, createRestaurant, createStaff } from '../helpers/factories.js'

const I = '/admin/inventory'
const fakeId = () => String(new mongoose.Types.ObjectId())

describe('convertToItemUnits (unit)', () => {
    it('handles same unit, metric and pack conversions', () => {
        expect(convertToItemUnits(2, 'kg', { unit: 'kg' })).toBe(2)
        expect(convertToItemUnits(250, 'g', { unit: 'kg' })).toBe(0.25)
        expect(convertToItemUnits(1.5, 'l', { unit: 'ml' })).toBe(1500)
        expect(convertToItemUnits(250, 'ml', { unit: 'pkt', packSize: 500, packUnit: 'ml' })).toBe(0.5)
        expect(convertToItemUnits(1, 'l', { unit: 'pkt', packSize: 500, packUnit: 'ml' })).toBe(2)
        expect(convertToItemUnits(3, 'pcs', { unit: 'kg' })).toBe(3) // unknown → 1:1
        expect(convertToItemUnits(0, 'kg', { unit: 'kg' })).toBe(0)
        expect(convertToItemUnits(-1, 'kg', { unit: 'kg' })).toBe(0)
    })
})

describe('items: create / list / update / delete', () => {
    it('creates an item with opening stock written to the ledger', async () => {
        const { token, branch } = await createRestaurant()
        const res = await asUser(token).post(I).send({ name: 'Basmati Rice', unit: 'kg', currentStock: 25, costPerUnit: 90, minStock: 5, category: 'Grains', itemType: 'ingredient' })
        expect(res.status).toBe(201)
        expect(res.body.item).toMatchObject({ name: 'Basmati Rice', currentStock: 25, costPerUnit: 90, stockValue: 2250, isLowStock: false })
        const tx = await InventoryTransaction.findOne({ inventoryItemId: res.body.item.id })
        expect(tx).toMatchObject({ type: 'restock', quantityDelta: 25, note: 'Opening stock', totalCost: 2250 })
        expect(String(tx.branchId)).toBe(String(branch._id))
    })

    it('409 for a duplicate name in the same branch (case-insensitive); 400 without a name', async () => {
        const { token } = await createRestaurant()
        await asUser(token).post(I).send({ name: 'Salt' })
        expect((await asUser(token).post(I).send({ name: 'SALT' })).status).toBe(409)
        expect((await asUser(token).post(I).send({ unit: 'kg' })).status).toBe(400)
    })

    it('a regex-like name is treated literally', async () => {
        const { token } = await createRestaurant()
        await asUser(token).post(I).send({ name: 'Oil (1L)' })
        expect((await asUser(token).post(I).send({ name: 'Oil (1L)x' })).status).toBe(201)
        expect((await asUser(token).post(I).send({ name: '.*' })).status).toBe(201)
    })

    it('GET / lists the branch items with summary and filters', async () => {
        const { token, admin, branch } = await createRestaurant()
        await createInventoryItem(admin, branch, { name: 'Tomato', category: 'Vegetables', currentStock: 1, minStock: 2, costPerUnit: 10 })
        await createInventoryItem(admin, branch, { name: 'Onion', category: 'Vegetables', currentStock: 0 })
        await createInventoryItem(admin, branch, { name: 'Cola 300ml', itemType: 'packaged', unit: 'pcs', currentStock: 50, supplierName: 'Bev Co' })
        const all = await asUser(token).get(I)
        expect(all.status).toBe(200)
        expect(all.body.summary).toMatchObject({ totalItems: 3, lowStockCount: 1, outOfStockCount: 1, unlinkedPackagedCount: 1, totalStockValue: 10 })
        expect(all.body.units).toContain('kg')
        expect((await asUser(token).get(`${I}?lowStockOnly=true`)).body.items).toHaveLength(2)
        expect((await asUser(token).get(`${I}?itemType=packaged`)).body.items).toHaveLength(1)
        expect((await asUser(token).get(`${I}?search=bev`)).body.items).toHaveLength(1)
        expect((await asUser(token).get(`${I}?search=(`)).status).toBe(200)
        expect((await asUser(token).get(`${I}?category=Vegetables`)).body.items).toHaveLength(2)
    })

    it('PATCH updates fields, renames linked ingredients and 409s on clash', async () => {
        const { token, admin, branch } = await createRestaurant()
        const rice = await createInventoryItem(admin, branch, { name: 'Rice' })
        await createInventoryItem(admin, branch, { name: 'Dal' })
        const dish = await createMenuItem(admin, { branchId: branch._id, ingredients: [{ inventoryItemId: rice._id, name: 'Rice', quantityPerUnit: 0.2, unit: 'kg' }] })
        const res = await asUser(token).patch(`${I}/${rice._id}`).send({ name: 'Sona Rice', minStock: 3, costPerUnit: -5, packSize: 'x', unit: 'furlong' })
        expect(res.body.item).toMatchObject({ name: 'Sona Rice', minStock: 3, costPerUnit: 0, packSize: 1, unit: 'kg' })
        expect((await MenuItem.findById(dish._id)).ingredients[0].name).toBe('Sona Rice')
        expect((await asUser(token).patch(`${I}/${rice._id}`).send({ name: 'dal' })).status).toBe(409)
        expect((await asUser(token).patch(`${I}/${rice._id}`).send({ name: '  ' })).status).toBe(400)
    })

    it('DELETE soft-deletes, unlinks dishes and brings back dishes hidden only because of it', async () => {
        const { token, admin, branch } = await createRestaurant()
        const paneer = await createInventoryItem(admin, branch, { name: 'Paneer', currentStock: 0 })
        const dish = await createMenuItem(admin, { branchId: branch._id, isAvailable: false, autoDisabledByInventory: true, ingredients: [{ inventoryItemId: paneer._id, name: 'Paneer', quantityPerUnit: 0.1, unit: 'kg' }] })
        expect((await asUser(token).delete(`${I}/${paneer._id}`)).status).toBe(200)
        expect((await InventoryItem.findById(paneer._id)).isActive).toBe(false)
        const d = await MenuItem.findById(dish._id)
        expect(d.ingredients).toHaveLength(0)
        expect(d.isAvailable).toBe(true)
        expect((await asUser(token).delete(`${I}/${paneer._id}`)).status).toBe(404)
    })

    it('bulk create: adds new rows, skips duplicates and invalid rows', async () => {
        const { token, admin, branch } = await createRestaurant()
        await createInventoryItem(admin, branch, { name: 'Sugar' })
        const res = await asUser(token).post(`${I}/bulk`).send({ items: [{ name: 'Tea' }, { name: 'sugar' }, { name: '' }, null] })
        expect(res.status).toBe(201)
        expect(res.body.created.map((c) => c.name)).toEqual(['Tea'])
        expect(res.body.skipped).toHaveLength(3)
        expect((await asUser(token).post(`${I}/bulk`).send({ items: [] })).status).toBe(400)
    })
})

describe('stock movements', () => {
    it('restock / usage / wastage / adjustment update stock and the ledger', async () => {
        const { token, admin, branch } = await createRestaurant()
        const milk = await createInventoryItem(admin, branch, { name: 'Milk', unit: 'l', currentStock: 10, costPerUnit: 50, minStock: 2 })
        const adj = (body) => asUser(token).post(`${I}/${milk._id}/adjust`).send(body)
        expect((await adj({ type: 'restock', quantity: 500, unit: 'ml', unitCost: 60 })).body.item).toMatchObject({ currentStock: 10.5, costPerUnit: 60 })
        expect((await adj({ type: 'usage', quantity: 2 })).body.item.currentStock).toBe(8.5)
        expect((await adj({ type: 'wastage', quantity: 100 })).body.item.currentStock).toBe(0) // never negative
        expect((await adj({ type: 'adjustment', quantity: 4 })).body.item.currentStock).toBe(4)
        const types = (await InventoryTransaction.find({ inventoryItemId: milk._id }).sort({ createdAt: 1 })).map((t) => t.type)
        expect(types).toEqual(['restock', 'usage', 'wastage', 'adjustment'])
        expect(await Notification.countDocuments({ eventType: 'low_inventory' })).toBe(1)
    })

    it.each([
        [{ type: 'steal', quantity: 1 }],
        [{ type: 'usage', quantity: 0 }],
        [{ type: 'usage', quantity: -1 }],
        [{ type: 'restock', quantity: 'abc' }],
    ])('400 for %j', async (body) => {
        const { token, admin, branch } = await createRestaurant()
        const it_ = await createInventoryItem(admin, branch)
        expect((await asUser(token).post(`${I}/${it_._id}/adjust`).send(body)).status).toBe(400)
    })

    it('running out hides linked dishes; restocking brings them back', async () => {
        const { token, admin, branch } = await createRestaurant()
        const cheese = await createInventoryItem(admin, branch, { name: 'Cheese', unit: 'kg', currentStock: 1 })
        const pizza = await createMenuItem(admin, { branchId: branch._id, ingredients: [{ inventoryItemId: cheese._id, name: 'Cheese', quantityPerUnit: 100, unit: 'g' }] })
        const out = await asUser(token).post(`${I}/${cheese._id}/adjust`).send({ type: 'usage', quantity: 1 })
        expect(out.body.item.menuSync.hidden).toHaveLength(1)
        expect(await MenuItem.findById(pizza._id)).toMatchObject({ isAvailable: false, autoDisabledByInventory: true })
        const back = await asUser(token).post(`${I}/${cheese._id}/adjust`).send({ type: 'restock', quantity: 1 })
        expect(back.body.item.menuSync.shown).toHaveLength(1)
        expect((await MenuItem.findById(pizza._id)).isAvailable).toBe(true)
    })

    it('a dish switched off by hand is never switched back on by restocking', async () => {
        const { token, admin, branch } = await createRestaurant()
        const flour = await createInventoryItem(admin, branch, { currentStock: 0 })
        const dish = await createMenuItem(admin, { branchId: branch._id, isAvailable: false, ingredients: [{ inventoryItemId: flour._id, name: 'Flour', quantityPerUnit: 1, unit: 'kg' }] })
        await asUser(token).post(`${I}/${flour._id}/adjust`).send({ type: 'restock', quantity: 5 })
        expect((await MenuItem.findById(dish._id)).isAvailable).toBe(false)
    })

    it('bulk restock and stock count', async () => {
        const { token, admin, branch } = await createRestaurant()
        const a = await createInventoryItem(admin, branch, { name: 'A', currentStock: 1, costPerUnit: 10 })
        const b = await createInventoryItem(admin, branch, { name: 'B', currentStock: 5 })
        const rs = await asUser(token).post(`${I}/bulk-restock`).send({ items: [{ id: String(a._id), quantity: 4, unitCost: 12 }, { id: 'bad', quantity: 1 }, { id: String(b._id), quantity: 0 }] })
        expect(rs.body.updated).toHaveLength(1)
        expect((await InventoryItem.findById(a._id)).currentStock).toBe(5)
        expect((await asUser(token).post(`${I}/bulk-restock`).send({ items: [] })).status).toBe(400)

        const sc = await asUser(token).post(`${I}/stock-count`).send({ counts: [{ id: String(a._id), actual: 3 }, { id: String(b._id), actual: 5 }, { id: String(b._id), actual: '' }] })
        expect(sc.body.checked).toBe(2)
        expect(sc.body.changes).toEqual([expect.objectContaining({ name: 'A', expected: 5, actual: 3, difference: -2, valueDifference: -24 })])
        expect((await asUser(token).post(`${I}/stock-count`).send({ counts: [{ id: String(a._id), actual: -1 }] })).status).toBe(400)
    })
})

describe('reports: shopping list, recipe costs, transactions, dashboard', () => {
    it('shopping list groups low and empty items by supplier with a buy suggestion', async () => {
        const { token, admin, branch } = await createRestaurant()
        await createInventoryItem(admin, branch, { name: 'Eggs', unit: 'pcs', currentStock: 0, minStock: 30, costPerUnit: 6, supplierName: 'Farm' })
        await createInventoryItem(admin, branch, { name: 'Butter', unit: 'kg', currentStock: 1, minStock: 2, parLevel: 5, costPerUnit: 500, supplierName: 'Farm' })
        await createInventoryItem(admin, branch, { name: 'Plenty', currentStock: 100, minStock: 1 })
        const res = await asUser(token).get(`${I}/shopping-list`)
        expect(res.body.totalItems).toBe(2)
        expect(res.body.items[0]).toMatchObject({ name: 'Eggs', reason: 'Finished', suggestedBuy: 60, estimatedCost: 360 })
        expect(res.body.items[1]).toMatchObject({ name: 'Butter', reason: 'Below alert level', suggestedBuy: 4 })
        expect(res.body.suppliers).toHaveLength(1)
        expect(res.body.estimatedCost).toBe(2360)
    })

    it('recipe costs: plate cost, profit and servings left', async () => {
        const { token, admin, branch } = await createRestaurant()
        const rice = await createInventoryItem(admin, branch, { name: 'Rice', unit: 'kg', currentStock: 1, costPerUnit: 100 })
        await createMenuItem(admin, { branchId: branch._id, name: 'Biryani', price: 200, ingredients: [{ inventoryItemId: rice._id, name: 'Rice', quantityPerUnit: 250, unit: 'g' }] })
        const res = await asUser(token).get(`${I}/recipe-costs`)
        expect(res.body.dishes[0]).toMatchObject({ name: 'Biryani', cost: 25, profit: 175, costPercent: 12.5, servingsLeft: 4 })
    })

    it('links: get, replace and auto-link suggestions', async () => {
        const { token, admin, branch } = await createRestaurant()
        const water = await createInventoryItem(admin, branch, { name: 'Water Bottle 1L', itemType: 'packaged', unit: 'pcs', currentStock: 10 })
        const dish = await createMenuItem(admin, { branchId: branch._id, name: 'Mineral Water', variants: [{ name: '500ml', price: 20 }, { name: '1L', price: 30 }] })
        const sugg = await asUser(token).get(`${I}/link-suggestions`)
        expect(sugg.body.suggestions[0]).toMatchObject({ inventoryItemId: String(water._id), menuItemId: String(dish._id), variantName: '1L' })
        const applied = await asUser(token).post(`${I}/auto-link`).send({ links: [sugg.body.suggestions[0], sugg.body.suggestions[0], { inventoryItemId: 'x' }] })
        expect(applied.body.applied).toBe(1)

        const links = await asUser(token).get(`${I}/${water._id}/links`)
        expect(links.body.dishes[0].links).toEqual([expect.objectContaining({ variantName: '1L', quantityPerUnit: 1 })])

        const put = await asUser(token).put(`${I}/${water._id}/links`).send({ links: [{ menuItemId: String(dish._id), quantityPerUnit: 2 }, { menuItemId: String(dish._id), quantityPerUnit: 0 }] })
        expect(put.body.linkedDishes).toBe(1)
        expect((await MenuItem.findById(dish._id)).ingredients).toEqual([expect.objectContaining({ quantityPerUnit: 2, variantName: '' })])
    })

    it('links never attach to another tenant\'s dish', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const item = await createInventoryItem(A.admin, A.branch)
        const foreignDish = await createMenuItem(B.admin, { branchId: B.branch._id })
        await asUser(A.token).put(`${I}/${item._id}/links`).send({ links: [{ menuItemId: String(foreignDish._id), quantityPerUnit: 1 }] })
        await asUser(A.token).post(`${I}/auto-link`).send({ links: [{ inventoryItemId: String(item._id), menuItemId: String(foreignDish._id) }] })
        expect((await MenuItem.findById(foreignDish._id)).ingredients).toHaveLength(0)
    })

    it('transactions list with filters and usage summary', async () => {
        const { token, admin, branch } = await createRestaurant()
        const item = await createInventoryItem(admin, branch, { currentStock: 10, costPerUnit: 10 })
        await asUser(token).post(`${I}/${item._id}/adjust`).send({ type: 'usage', quantity: 2 })
        await asUser(token).post(`${I}/${item._id}/adjust`).send({ type: 'wastage', quantity: 1 })
        const res = await asUser(token).get(`${I}/transactions?days=7`)
        expect(res.status).toBe(200)
        expect(res.body.transactions).toHaveLength(2)
        expect((await asUser(token).get(`${I}/transactions?type=wastage&itemId=${item._id}`)).body.transactions).toHaveLength(1)
    })

    it('dashboard: KPIs for a branch and for all branches; bad tz/range are tolerated', async () => {
        const { token, admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const item = await createInventoryItem(admin, branch, { currentStock: 0, costPerUnit: 10 })
        await createInventoryItem(admin, b2, { currentStock: 3, costPerUnit: 10 })
        await asUser(token).post(`${I}/${item._id}/adjust`).send({ type: 'restock', quantity: 5 })
        await asUser(token).post(`${I}/${item._id}/adjust`).send({ type: 'usage', quantity: 1 })
        const one = await asUser(token).get(`${I}/dashboard?tz=Asia/Kolkata`)
        expect(one.status).toBe(200)
        expect(one.body.kpis).toMatchObject({ bought: 50, used: 10, stockValue: 40, itemCount: 1 })
        const all = await asUser(token).get(`${I}/dashboard?scope=all&tz=Not/AZone&from=bad&to=2026-01-01&granularity=hour`)
        expect(all.status).toBe(200)
        expect(all.body.scope.branchId).toBeNull()
        expect(all.body.kpis.itemCount).toBe(2)
    })
})

describe('staff cash / expenses', () => {
    it('create, list, settle (toggle), delete', async () => {
        const { token, admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch, { name: 'Raju' })
        const c = await asUser(token).post(`${I}/expenses`).send({ staffId: String(staff._id), amount: 500.555, category: 'Advance' })
        expect(c.status).toBe(201)
        expect(c.body.expense).toMatchObject({ staffName: 'Raju', amount: 500.56, status: 'pending' })
        await asUser(token).post(`${I}/expenses`).send({ staffName: 'Vendor', amount: 100, status: 'settled' })
        const list = await asUser(token).get(`${I}/expenses`)
        expect(list.body.summary).toEqual({ pendingTotal: 500.56, settledTotal: 100, allTotal: 600.56 })
        expect(list.body.categories).toContain('Advance')
        expect((await asUser(token).get(`${I}/expenses?status=settled`)).body.expenses).toHaveLength(1)

        const s = await asUser(token).patch(`${I}/expenses/${c.body.expense.id}/settle`).send({ method: 'salary_deduction', salaryMonth: '2026-11' })
        expect(s.body.expense).toMatchObject({ status: 'settled', settlementMethod: 'salary_deduction', salaryMonth: '2026-11' })
        const back = await asUser(token).patch(`${I}/expenses/${c.body.expense.id}/settle`).send({})
        expect(back.body.expense.status).toBe('pending')
        expect((await asUser(token).delete(`${I}/expenses/${c.body.expense.id}`)).status).toBe(200)
        expect((await asUser(token).delete(`${I}/expenses/${c.body.expense.id}`)).status).toBe(404)
    })

    it('400 for bad amounts or no recipient', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post(`${I}/expenses`).send({ staffName: 'X', amount: 0 })).status).toBe(400)
        expect((await asUser(token).post(`${I}/expenses`).send({ amount: 10 })).status).toBe(400)
        expect((await asUser(token).post(`${I}/expenses`).send({ staffId: 'bad', amount: 10 })).status).toBe(400)
    })

    it('staff-cash summary, settle in salary and undo', async () => {
        const { token, admin, branch } = await createRestaurant()
        const { staff } = await createStaff(admin, branch, { name: 'Sita' })
        await InventoryExpense.create([
            { adminId: admin._id, branchId: branch._id, staffId: staff._id, staffName: 'Sita', amount: 200, status: 'pending' },
            { adminId: admin._id, branchId: branch._id, staffId: staff._id, staffName: 'Sita', amount: 300, status: 'pending' },
        ])
        const sum = await asUser(token).get(`${I}/staff-cash-summary?tz=Asia/Kolkata`)
        expect(sum.body.totals.pendingTotal).toBe(500)
        expect(sum.body.staff[0]).toMatchObject({ staffName: 'Sita', pendingCount: 2 })

        const month = sum.body.months.thisMonth.key
        const settle = await asUser(token).post(`${I}/expenses/settle-salary`).send({ staffId: String(staff._id), salaryMonth: month, include: 'all' })
        expect(settle.body).toMatchObject({ count: 2, total: 500, salaryMonth: month })
        expect((await asUser(token).post(`${I}/expenses/settle-salary`).send({ staffId: String(staff._id), salaryMonth: month, include: 'all' })).status).toBe(400)
        expect((await asUser(token).post(`${I}/expenses/settle-salary`).send({ staffId: String(staff._id), salaryMonth: '2026-13' })).status).toBe(400)
        expect((await asUser(token).post(`${I}/expenses/settle-salary`).send({ salaryMonth: month })).status).toBe(400)

        const undo = await asUser(token).post(`${I}/expenses/undo-salary`).send({ staffId: String(staff._id), salaryMonth: month })
        expect(undo.body.restored).toBe(2)
        expect((await asUser(token).post(`${I}/expenses/undo-salary`).send({ salaryMonth: 'x' })).status).toBe(400)
        expect((await asUser(token).post(`${I}/expenses/undo-salary`).send({ salaryMonth: month })).status).toBe(400)
    })
})

describe('access control and isolation', () => {
    it('permissions: kitchen (inventory.view) can read but not write; waiter cannot read; 401 anonymous', async () => {
        const { admin, branch } = await createRestaurant()
        const item = await createInventoryItem(admin, branch)
        const { token: kitchen } = await createStaff(admin, branch, { role: 'kitchen' })
        const { token: waiter } = await createStaff(admin, branch, { role: 'waiter' })
        expect((await asUser(kitchen).get(I)).status).toBe(200)
        expect((await asUser(kitchen).post(`${I}/${item._id}/adjust`).send({ type: 'usage', quantity: 1 })).status).toBe(403)
        expect((await asUser(waiter).get(I)).status).toBe(403)
        expect((await anon.get(I)).status).toBe(401)
        const { token: storekeeper } = await createStaff(admin, branch, { role: 'other', permissions: ['inventory.update'] })
        expect((await asUser(storekeeper).post(`${I}/${item._id}/adjust`).send({ type: 'usage', quantity: 1 })).status).toBe(200)
    })

    it('managers are locked to their branch', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const other = await createInventoryItem(admin, branch, { name: 'Main only' })
        const { token } = await createManager(admin, b2)
        const res = await asUser(token).get(`${I}?branchId=${branch._id}`)
        expect(res.body.branch.id).toBe(String(b2._id))
        expect(res.body.branches).toHaveLength(1)
        expect((await asUser(token).patch(`${I}/${other._id}`).send({ minStock: 9 })).status).toBe(404)
        expect((await asUser(token).post(`${I}/${other._id}/adjust`).send({ type: 'usage', quantity: 1 })).status).toBe(404)
        await asUser(token).post(`${I}/bulk-restock`).send({ items: [{ id: String(other._id), quantity: 5 }] })
        expect((await InventoryItem.findById(other._id)).currentStock).toBe(10)
    })

    it('another tenant\'s items, expenses and branches are invisible and untouchable', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bItem = await createInventoryItem(B.admin, B.branch)
        const bExp = await InventoryExpense.create({ adminId: B.admin._id, branchId: B.branch._id, staffName: 'B staff', amount: 50 })
        const a = asUser(A.token)
        expect((await a.get(`${I}?branchId=${B.branch._id}`)).status).toBe(404)
        expect((await a.get(`${I}/dashboard?branchId=${B.branch._id}`)).status).toBe(404)
        expect((await a.patch(`${I}/${bItem._id}`).send({ name: 'pwn' })).status).toBe(404)
        expect((await a.post(`${I}/${bItem._id}/adjust`).send({ type: 'usage', quantity: 1 })).status).toBe(404)
        expect((await a.delete(`${I}/${bItem._id}`)).status).toBe(404)
        expect((await a.get(`${I}/${bItem._id}/links`)).status).toBe(404)
        await a.post(`${I}/stock-count`).send({ counts: [{ id: String(bItem._id), actual: 0 }] })
        await a.post(`${I}/bulk-restock`).send({ items: [{ id: String(bItem._id), quantity: 5 }] })
        expect((await InventoryItem.findById(bItem._id)).currentStock).toBe(10)
        expect((await a.patch(`${I}/expenses/${bExp._id}/settle`)).status).toBe(404)
        expect((await a.delete(`${I}/expenses/${bExp._id}`)).status).toBe(404)
        expect((await a.post(`${I}`).send({ name: 'x', branchId: String(B.branch._id) })).status).toBe(404)
        expect((await a.get(`${I}/expenses?branchId=${fakeId()}`)).status).toBe(404)
    })
})
