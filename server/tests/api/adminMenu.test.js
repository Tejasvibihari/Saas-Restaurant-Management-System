import fs from 'node:fs'
import path from 'node:path'
import mongoose from 'mongoose'
import { describe, expect, it } from 'vitest'
import MenuCategory from '../../src/models/admin/menuCategory.model.js'
import MenuItem from '../../src/models/admin/menuItem.model.js'
import { setPremiumPin } from '../../src/services/premiumAi.service.js'
import { UPLOADS_ROOT } from '../../src/services/upload.service.js'
import { anon, asUser, PNG_DATA_URL } from '../helpers/api.js'
import {
    createBranch,
    createCategory,
    createManager,
    createMenuItem,
    createRestaurant,
    createStaff,
} from '../helpers/factories.js'
import { routeFetch } from '../helpers/fetch.js'
import { routeDns } from '../helpers/dns.js'
import { useRealTransport } from '../helpers/remote.js'

const M = '/admin/menu'
const fakeId = () => String(new mongoose.Types.ObjectId())
const onDisk = (p) => fs.existsSync(path.join(UPLOADS_ROOT, p.replace(/^\/uploads\//, '')))
const PNG_BYTES = Buffer.from(PNG_DATA_URL.split(',')[1], 'base64')

describe('categories', () => {
    it('create, list (sorted), rename, delete', async () => {
        const { token, branch } = await createRestaurant()
        const c = await asUser(token).post(`${M}/categories`).send({ name: 'Starters', description: 'Small plates', sortOrder: 2 })
        expect(c.status).toBe(201)
        expect(c.body.category).toMatchObject({ name: 'Starters', slug: 'starters', branchId: String(branch._id) })
        await asUser(token).post(`${M}/categories`).send({ name: 'Breads', sortOrder: 1 })
        const list = await asUser(token).get(`${M}/categories`)
        expect(list.body.categories.map((x) => x.name)).toEqual(['Breads', 'Starters'])

        const id = c.body.category.id
        const upd = await asUser(token).patch(`${M}/categories/${id}`).send({ name: 'Appetizers', sortOrder: 5, isActive: false })
        expect(upd.status).toBe(200)
        expect(upd.body.category).toMatchObject({ name: 'Appetizers', isActive: false })
        expect((await asUser(token).delete(`${M}/categories/${id}`)).status).toBe(200)
        expect((await asUser(token).delete(`${M}/categories/${id}`)).status).toBe(404)
    })

    it('409 for a duplicate name in a branch; allowed in another branch', async () => {
        const { token, admin } = await createRestaurant()
        const b2 = await createBranch(admin)
        await asUser(token).post(`${M}/categories`).send({ name: 'Mains' })
        expect((await asUser(token).post(`${M}/categories`).send({ name: 'mains' })).status).toBe(409)
        expect((await asUser(token).post(`${M}/categories`).send({ name: 'Mains', branchId: String(b2._id) })).status).toBe(201)
    })

    it('400 for missing / too long names and non-numeric sortOrder; 409 on rename clash', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post(`${M}/categories`).send({})).status).toBe(400)
        expect((await asUser(token).post(`${M}/categories`).send({ name: 'x'.repeat(81) })).status).toBe(400)
        const a = (await asUser(token).post(`${M}/categories`).send({ name: 'A' })).body.category
        await asUser(token).post(`${M}/categories`).send({ name: 'B' })
        expect((await asUser(token).patch(`${M}/categories/${a.id}`).send({ name: 'B' })).status).toBe(409)
        expect((await asUser(token).patch(`${M}/categories/${a.id}`).send({ sortOrder: 'abc' })).status).toBe(400)
        expect((await asUser(token).patch(`${M}/categories/${a.id}`).send({ name: '' })).status).toBe(400)
    })

    it('seed creates the default categories (idempotent)', async () => {
        const { token } = await createRestaurant()
        const first = await asUser(token).post(`${M}/categories/seed`)
        expect(first.status).toBe(201)
        expect(first.body.categories.length).toBeGreaterThan(3)
        const again = await asUser(token).post(`${M}/categories/seed`)
        expect(again.body.categories.length).toBe(first.body.categories.length)
    })

    it('tenant isolation: cannot edit/delete another restaurant\'s category or read its branch', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bCat = await createCategory(B.admin, { branchId: B.branch._id })
        expect((await asUser(A.token).patch(`${M}/categories/${bCat._id}`).send({ name: 'Pwned' })).status).toBe(404)
        expect((await asUser(A.token).delete(`${M}/categories/${bCat._id}`)).status).toBe(404)
        expect((await asUser(A.token).get(`${M}/categories?branchId=${B.branch._id}`)).status).toBe(404)
        expect((await MenuCategory.findById(bCat._id)).name).not.toBe('Pwned')
    })

    it('a manager is limited to their own branch', async () => {
        const { admin, branch } = await createRestaurant()
        const b2 = await createBranch(admin)
        const { token } = await createManager(admin, b2)
        const mainCat = await createCategory(admin, { branchId: branch._id })
        const res = await asUser(token).post(`${M}/categories`).send({ name: 'Mine', branchId: String(branch._id) })
        expect(res.body.category.branchId).toBe(String(b2._id))
        expect((await asUser(token).patch(`${M}/categories/${mainCat._id}`).send({ name: 'x' })).status).toBe(404)
    })

    it('staff: menu.view can list; nobody below manager can write', async () => {
        const { admin, branch } = await createRestaurant()
        const { token: waiter } = await createStaff(admin, branch, { role: 'waiter' })
        const { token: none } = await createStaff(admin, branch, { role: 'other', permissions: ['inventory.view'] })
        expect((await asUser(waiter).get(`${M}/categories`)).status).toBe(200)
        expect((await asUser(none).get(`${M}/categories`)).status).toBe(403)
        expect((await asUser(waiter).post(`${M}/categories`).send({ name: 'x' })).status).toBe(403)
        expect((await asUser(waiter).post(`${M}/categories/seed`)).status).toBe(403)
    })
})

describe('items', () => {
    it('creates an item with variants, customisations, combo and discount', async () => {
        const { token } = await createRestaurant()
        const cat = (await asUser(token).post(`${M}/categories`).send({ name: 'Pizza' })).body.category
        const res = await asUser(token).post(`${M}/items`).send({
            name: 'Margherita',
            categoryId: cat.id,
            foodType: 'veg',
            variants: [{ name: 'Small', price: 199 }, { name: 'Large', price: 349, isDefault: true }],
            customizationGroups: [{ name: 'Toppings', selectionType: 'multiple', options: [{ name: 'Olives', price: 30 }] }],
            discount: { enabled: true, type: 'percentage', value: 10, label: 'Happy hour' },
            tags: ['a', 'b', '', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'],
        })
        expect(res.status).toBe(201)
        const item = res.body.item
        expect(item.price).toBe(199) // lowest variant when no price is given
        expect(item.category).toBe('Pizza')
        expect(item.variants).toHaveLength(2)
        expect(item.customizationGroups[0].options[0]).toMatchObject({ name: 'Olives', price: 30 })
        expect(item.discount).toMatchObject({ enabled: true, value: 10 })
        expect(item.tags).toHaveLength(10)
    })

    it.each([
        [{ price: 10 }, /Dish name/],
        [{ name: 'x'.repeat(121), price: 10 }, /Dish name/],
        [{ name: 'X' }, /valid price/],
        [{ name: 'X', price: -1 }, /valid price/],
        [{ name: 'X', price: 1, variants: [{ name: '', price: 1 }] }, /variant/],
        [{ name: 'X', price: 1, variants: [{ name: 'a', price: -5 }] }, /variant/],
        [{ name: 'X', price: 1, customizationGroups: [{ options: [] }] }, /customization group/],
        [{ name: 'X', price: 1, customizationGroups: [{ name: 'G', options: [{ name: '', price: 1 }] }] }, /Invalid option/],
        [{ name: 'X', price: 1, discount: { enabled: true, type: 'percentage', value: 150 } }, /exceed 100/],
        [{ name: 'X', price: 1, discount: { startsAt: 'nope' } }, /start date/],
        [{ name: 'X', price: 1, discount: { endsAt: 'nope' } }, /end date/],
        [{ name: 'X', price: 1, discount: { startsAt: '2030-01-02', endsAt: '2030-01-01' } }, /after start/],
        [{ name: 'X', price: 1, categoryId: 'bad' }, /Invalid categoryId/],
        [{ name: 'X', price: 1, imageUrl: 42 }, /imageUrl must be a string/],
    ])('400 for invalid item %#', async (body, msg) => {
        const { token } = await createRestaurant()
        const res = await asUser(token).post(`${M}/items`).send(body)
        expect(res.status).toBe(400)
        expect(res.body.message).toMatch(msg)
    })

    it('400 when the category belongs to another branch or tenant', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bCat = await createCategory(B.admin, { branchId: B.branch._id })
        const res = await asUser(A.token).post(`${M}/items`).send({ name: 'X', price: 1, categoryId: String(bCat._id) })
        expect(res.status).toBe(400)
    })

    it('stores a data-URL image under the owner folder and deletes it on replace/delete', async () => {
        const { token, admin } = await createRestaurant()
        const created = await asUser(token).post(`${M}/items`).send({ name: 'Pic', price: 5, imageUrl: PNG_DATA_URL })
        const img = created.body.item.imageUrl
        expect(img).toMatch(new RegExp(`^/uploads/admin/${admin._id}/menu/dish-`))
        expect(onDisk(img)).toBe(true)
        const upd = await asUser(token).patch(`${M}/items/${created.body.item.id}`).send({ imageUrl: PNG_DATA_URL })
        expect(onDisk(img)).toBe(false)
        await asUser(token).delete(`${M}/items/${created.body.item.id}`)
        expect(onDisk(upd.body.item.imageUrl)).toBe(false)
    })

    it('BUG-003: replacing, deleting or bulk-deleting an item that points at another tenant\'s image keeps their file', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const bImg = (await asUser(B.token).post(`${M}/items`).send({ name: 'B pic', price: 5, imageUrl: PNG_DATA_URL })).body.item.imageUrl
        expect(onDisk(bImg)).toBe(true)

        const one = (await asUser(A.token).post(`${M}/items`).send({ name: 'A1', price: 5, imageUrl: bImg })).body.item
        await asUser(A.token).patch(`${M}/items/${one.id}`).send({ imageUrl: '' })
        const two = (await asUser(A.token).post(`${M}/items`).send({ name: 'A2', price: 5, imageUrl: bImg })).body.item
        await asUser(A.token).delete(`${M}/items/${two.id}`)
        const three = (await asUser(A.token).post(`${M}/items`).send({ name: 'A3', price: 5, imageUrl: bImg })).body.item
        await asUser(A.token).post(`${M}/items/bulk-delete`).send({ itemIds: [three.id] })

        expect(onDisk(bImg)).toBe(true)
    })

    it('downloads a remote image when possible, keeps the URL when the download fails', async () => {
        const { token } = await createRestaurant()
        routeFetch([['cdn.example/ok.png', () => new Response(PNG_BYTES, { status: 200, headers: { 'content-type': 'image/png' } })], ['cdn.example/broken', () => ({ status: 404 })]])
        const ok = await asUser(token).post(`${M}/items`).send({ name: 'Remote', price: 5, imageUrl: 'https://cdn.example/ok.png' })
        expect(ok.body.item.imageUrl).toMatch(/^\/uploads\//)
        const bad = await asUser(token).post(`${M}/items`).send({ name: 'Remote2', price: 5, imageUrl: 'https://cdn.example/broken.png' })
        expect(bad.body.item.imageUrl).toBe('https://cdn.example/broken.png')
    })

    it('BUG-016: an internal imageUrl is never fetched by the server', async () => {
        const { token } = await createRestaurant()
        useRealTransport()
        routeDns({ 'metadata.evil.test': '169.254.169.254' })
        for (const imageUrl of ['http://169.254.169.254/latest/meta-data/', 'http://127.0.0.1:27017/', 'http://metadata.evil.test/x.png']) {
            const res = await asUser(token).post(`${M}/items`).send({ name: `Ssrf ${imageUrl.length}`, price: 5, imageUrl })
            expect(res.status).toBe(201)
            expect(res.body.item.imageUrl).not.toMatch(/^\/uploads\//)
        }
        expect(fetch).not.toHaveBeenCalled()
    })

    it('list filters: search, categoryId, foodType, isCombo; 400 on bad filters', async () => {
        const { token, admin, branch } = await createRestaurant()
        const cat = await createCategory(admin, { branchId: branch._id })
        await createMenuItem(admin, { branchId: branch._id, name: 'Paneer Tikka', categoryId: cat._id })
        await createMenuItem(admin, { branchId: branch._id, name: 'Chicken Wings', foodType: 'non_veg' })
        await createMenuItem(admin, { branchId: branch._id, name: 'Meal Box', isCombo: true })
        const get = (q) => asUser(token).get(`${M}/items${q}`)
        expect((await get('')).body.items).toHaveLength(3)
        expect((await get('?search=paneer')).body.items.map((i) => i.name)).toEqual(['Paneer Tikka'])
        expect((await get(`?categoryId=${cat._id}`)).body.items).toHaveLength(1)
        expect((await get('?foodType=non_veg')).body.items).toHaveLength(1)
        expect((await get('?isCombo=true')).body.items).toHaveLength(1)
        expect((await get('?foodType=alien')).status).toBe(400)
        expect((await get('?isCombo=maybe')).status).toBe(400)
        expect((await get('?search=a&search=b')).status).toBe(400)
    })

    it('legacy items without a branch are adopted by the main branch on read', async () => {
        const { token, admin, branch } = await createRestaurant()
        const legacy = await createMenuItem(admin, { branchId: null })
        await asUser(token).get(`${M}/items`)
        expect(String((await MenuItem.findById(legacy._id)).branchId)).toBe(String(branch._id))
    })

    it('update: fields, availability (clears the inventory auto-disable flag), validation', async () => {
        const { token, admin, branch } = await createRestaurant()
        const item = await createMenuItem(admin, { branchId: branch._id, isAvailable: false, autoDisabledByInventory: true })
        const res = await asUser(token).patch(`${M}/items/${item._id}`).send({ name: 'New', price: 250, foodType: 'egg', isAvailable: true, isFeatured: true })
        expect(res.status).toBe(200)
        expect(res.body.item).toMatchObject({ name: 'New', price: 250, foodType: 'egg', isAvailable: true, autoDisabledByInventory: false })
        for (const body of [{ name: '' }, { price: -1 }, { foodType: 'x' }]) {
            expect((await asUser(token).patch(`${M}/items/${item._id}`).send(body)).status).toBe(400)
        }
        expect((await asUser(token).patch(`${M}/items/${fakeId()}`).send({})).status).toBe(404)
    })

    it('bulk-delete deletes only the caller\'s items', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const a = await createMenuItem(A.admin, { branchId: A.branch._id })
        const b = await createMenuItem(B.admin, { branchId: B.branch._id })
        const res = await asUser(A.token).post(`${M}/items/bulk-delete`).send({ itemIds: [String(a._id), String(b._id)] })
        expect(res.body.deletedCount).toBe(1)
        expect(await MenuItem.exists({ _id: b._id })).toBeTruthy()
        expect((await asUser(A.token).post(`${M}/items/bulk-delete`).send({ itemIds: [] })).status).toBe(400)
    })

    it('tenant isolation on update / delete', async () => {
        const A = await createRestaurant()
        const B = await createRestaurant()
        const b = await createMenuItem(B.admin, { branchId: B.branch._id, price: 100 })
        expect((await asUser(A.token).patch(`${M}/items/${b._id}`).send({ price: 1 })).status).toBe(404)
        expect((await asUser(A.token).delete(`${M}/items/${b._id}`)).status).toBe(404)
        expect((await MenuItem.findById(b._id)).price).toBe(100)
    })

    it('staff with menu.availability still cannot edit items (owner/manager only)', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createStaff(admin, branch, { role: 'kitchen' })
        const item = await createMenuItem(admin, { branchId: branch._id })
        expect((await asUser(token).get(`${M}/items`)).status).toBe(200)
        expect((await asUser(token).patch(`${M}/items/${item._id}`).send({ isAvailable: false })).status).toBe(403)
    })

    it('401 anonymous', async () => {
        expect((await anon.get(`${M}/items`)).status).toBe(401)
    })
})

describe('AI helpers (external calls mocked)', () => {
    it('image-search: 400 for a short query; local-only search never calls the web', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).get(`${M}/image-search?q=a`)).status).toBe(400)
        const res = await asUser(token).get(`${M}/image-search?q=paneer tikka&local=1`)
        expect(res.status).toBe(200)
        expect(res.body.webSearched).toBe(false)
        expect(fetch).not.toHaveBeenCalled()
    })

    it('generate-description: 400 without a name; falls back without an API key', async () => {
        const { token } = await createRestaurant()
        expect((await asUser(token).post(`${M}/generate-description`).send({})).status).toBe(400)
        const res = await asUser(token).post(`${M}/generate-description`).send({ name: 'Butter Chicken', category: 'Mains' })
        expect(res.status).toBe(200)
        expect(JSON.stringify(res.body).length).toBeGreaterThan(20)
    })

    it('ai-models lists Gemini and ChatGPT; ChatGPT is unavailable without a PIN', async () => {
        const { token } = await createRestaurant()
        const res = await asUser(token).get(`${M}/ai-models`)
        expect(res.status).toBe(200)
        const openai = res.body.models.find((m) => m.id === 'openai')
        expect(openai).toMatchObject({ premium: true, requiresPin: true, available: false })
    })

    it('ai-models/unlock: 400 format, 403 no PIN set, 400 wrong, 200 right', async () => {
        const { token } = await createRestaurant()
        const unlock = (pin) => asUser(token).post(`${M}/ai-models/unlock`).send({ pin })
        expect((await unlock('12')).status).toBe(400)
        expect((await unlock('123456')).status).toBe(403)
        await setPremiumPin('654321', null)
        expect((await unlock('123456')).status).toBe(400)
        const ok = await unlock('654321')
        expect(ok.status).toBe(200)
        expect(ok.body.unlockToken).toBeTruthy()
    })

    it('extract-from-file: rejects unknown models, too many files, bad types; 503 without an API key', async () => {
        const { token } = await createRestaurant()
        const post = (body) => asUser(token).post(`${M}/extract-from-file`).send(body)
        const unknown = await post({ aiProvider: 'llama', fileDataUrls: [PNG_DATA_URL] })
        expect(unknown.status).toBe(400)
        expect(unknown.body.message).toMatch(/Unknown AI model/)
        expect((await post({ fileDataUrls: ['data:text/plain;base64,aGk='] })).status).toBe(400)
        expect((await post({ fileDataUrls: Array.from({ length: 30 }, () => PNG_DATA_URL) })).status).toBe(400)
        expect((await post({ fileDataUrl: PNG_DATA_URL })).status).toBe(503)
    })

    it('extract-from-file with ChatGPT requires a valid unlock token', async () => {
        process.env.OPENAI_API_KEY = 'test'
        try {
            const { token } = await createRestaurant()
            const res = await asUser(token).post(`${M}/extract-from-file`).send({ aiProvider: 'openai', fileDataUrl: PNG_DATA_URL })
            expect(res.status).toBe(403)
            const forged = await asUser(token).post(`${M}/extract-from-file`).send({ aiProvider: 'openai', aiUnlockToken: 'forged', fileDataUrl: PNG_DATA_URL })
            expect(forged.status).toBe(403)
        } finally {
            process.env.OPENAI_API_KEY = ''
        }
    })

    it('an unlock token from one owner does not unlock ChatGPT for another', async () => {
        process.env.OPENAI_API_KEY = 'test'
        try {
            const A = await createRestaurant()
            const B = await createRestaurant()
            await setPremiumPin('654321', null)
            const tokenA = (await asUser(A.token).post(`${M}/ai-models/unlock`).send({ pin: '654321' })).body.unlockToken
            const res = await asUser(B.token).post(`${M}/extract-from-file`).send({ aiProvider: 'openai', aiUnlockToken: tokenA, fileDataUrl: PNG_DATA_URL })
            expect(res.status).toBe(403)
        } finally {
            process.env.OPENAI_API_KEY = ''
        }
    })

    it('extract-from-file with Gemini parses the AI JSON into categories and dishes', async () => {
        process.env.GEMINI_API_KEY = 'test'
        try {
            const { token } = await createRestaurant()
            const aiMenu = { items: [{ name: 'Dal Makhani', price: '₹ 220', category: 'Mains', foodType: 'veg', variants: [], addOns: [] }] }
            routeFetch([['generativelanguage.googleapis.com', () => ({ body: { candidates: [{ content: { parts: [{ text: JSON.stringify(aiMenu) }] } }] } })]])
            const res = await asUser(token).post(`${M}/extract-from-file`).send({ fileDataUrl: PNG_DATA_URL, autoFetchImages: false })
            expect(res.body.message ?? '').toBe('')
            expect(res.status).toBe(200)
            expect(JSON.stringify(res.body)).toMatch(/Dal Makhani/)
        } finally {
            process.env.GEMINI_API_KEY = ''
        }
    })

    it('bulk-import creates categories and items; 400 when nothing is selected', async () => {
        const { token, admin } = await createRestaurant()
        expect((await asUser(token).post(`${M}/bulk-import`).send({ items: [] })).status).toBe(400)
        const res = await asUser(token).post(`${M}/bulk-import`).send({
            items: [
                { name: 'Samosa', price: 30, category: 'Snacks' },
                { name: 'Lassi', price: 60, category: 'Drinks' },
            ],
        })
        expect(res.status).toBe(201)
        expect(await MenuItem.countDocuments({ adminId: admin._id })).toBe(2)
        expect(await MenuCategory.countDocuments({ adminId: admin._id })).toBeGreaterThanOrEqual(2)
    })

    it('AI endpoints are owner/manager only', async () => {
        const { admin, branch } = await createRestaurant()
        const { token } = await createStaff(admin, branch, { permissions: ['*'] })
        for (const [m, p] of [['get', '/image-search?q=abc'], ['post', '/generate-description'], ['get', '/ai-models'], ['post', '/ai-models/unlock'], ['post', '/extract-from-file'], ['post', '/bulk-import']]) {
            expect((await asUser(token)[m](`${M}${p}`).send({})).status, p).toBe(403)
        }
    })
})
