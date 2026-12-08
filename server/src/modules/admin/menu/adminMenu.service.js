import Branch from '../../../models/admin/branch.model.js'
import MenuCategory from '../../../models/admin/menuCategory.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import {
    findExactLocalFoodImage,
    findLocalFoodImageMatches,
    listLocalFoodImages,
    matchLocalFoodImagesWithAi,
} from '../../../services/localFoodImages.service.js'
import {
    deleteLocalUpload,
    saveBase64Image,
    saveRemoteImage,
} from '../../../services/upload.service.js'
import {
    assertObjectId,
    escapeRegExp,
    HttpError,
    parseBooleanQuery,
    parseStringQuery,
} from '../../../utils/http.js'

const VALID_FOOD_TYPES = ['veg', 'non_veg', 'egg', 'vegan']
const VALID_SELECTION_TYPES = ['single', 'multiple']
const VALID_DISCOUNT_TYPES = ['percentage', 'flat']

function toSlug(name) {
    return String(name)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 100) || 'category'
}

async function resolveItemImage(nextUrl, prevUrl, adminId = null) {
    if (nextUrl === undefined) return { imageUrl: prevUrl ?? '', toDelete: null }
    if (!nextUrl) {
        return {
            imageUrl: '',
            toDelete: prevUrl?.startsWith('/uploads/') ? prevUrl : null,
        }
    }
    if (typeof nextUrl !== 'string') {
        throw new HttpError(400, 'imageUrl must be a string.')
    }
    const trimmed = nextUrl.trim()
    const ownPathMatch = trimmed.match(/^https?:\/\/[^/]+(\/(?:uploads|food)\/.+)$/i)
    const normalized = ownPathMatch ? ownPathMatch[1] : trimmed

    const folder = adminId ? `admin/${adminId}/menu` : 'admin/menu'
    if (normalized.startsWith('data:image/')) {
        const saved = await saveBase64Image(normalized, {
            folder,
            prefix: 'dish',
        })
        return {
            imageUrl: saved,
            toDelete: prevUrl?.startsWith('/uploads/') && prevUrl !== saved ? prevUrl : null,
        }
    }
    if (/^https?:\/\//i.test(normalized)) {
        const saved = await saveRemoteImage(normalized, {
            folder,
            prefix: 'dish',
        })
        const finalUrl = saved || normalized
        return {
            imageUrl: finalUrl,
            toDelete: prevUrl?.startsWith('/uploads/') && prevUrl !== finalUrl ? prevUrl : null,
        }
    }
    return {
        imageUrl: normalized,
        toDelete:
            prevUrl?.startsWith('/uploads/') && prevUrl !== normalized ? prevUrl : null,
    }
}

/* -------------------------------------------------------------------
   Branch Resolution & Menu Cloning
-------------------------------------------------------------------- */

export async function resolveMenuBranch(adminId, requestedBranchId, actorBranchId = null) {
    const targetId = actorBranchId || requestedBranchId
    if (targetId) {
        assertObjectId(String(targetId), 'branchId')
        const branch = await Branch.findOne({ _id: targetId, adminId })
        if (!branch) throw new HttpError(404, 'Branch not found.')
        if (branch.isMainBranch) {
            await Promise.all([
                MenuCategory.updateMany({ adminId, branchId: null }, { $set: { branchId: branch._id } }),
                MenuItem.updateMany({ adminId, branchId: null }, { $set: { branchId: branch._id } }),
            ])
        }
        return branch
    }

    let branch = await Branch.findOne({ adminId }).sort({ isMainBranch: -1, createdAt: 1 })
    if (!branch) {
        branch = await Branch.create({
            adminId,
            name: 'Main Branch',
            isMainBranch: true,
            contactNumber: '0000000000',
            managerType: 'owner',
        })
    }

    await Promise.all([
        MenuCategory.updateMany({ adminId, branchId: null }, { $set: { branchId: branch._id } }),
        MenuItem.updateMany({ adminId, branchId: null }, { $set: { branchId: branch._id } }),
    ])

    return branch
}

let categoryIndexesReady = false
async function ensureBranchCategoryIndex() {
    if (categoryIndexesReady) return
    try {
        await MenuCategory.collection.dropIndex('adminId_1_slug_1')
    } catch {
        // Index already dropped or never existed
    }
    await MenuCategory.syncIndexes().catch(() => {})
    categoryIndexesReady = true
}

export async function copyMenuFromMainBranch(adminId, targetBranchId) {
    await ensureBranchCategoryIndex()
    const mainBranch = await Branch.findOne({ adminId }).sort({ isMainBranch: -1, createdAt: 1 })
    if (!mainBranch || String(mainBranch._id) === String(targetBranchId)) {
        return { categoriesCopied: 0, itemsCopied: 0 }
    }

    const [sourceCategories, sourceItems] = await Promise.all([
        MenuCategory.find({
            adminId,
            $or: [{ branchId: mainBranch._id }, { branchId: null }],
        }).lean(),
        MenuItem.find({
            adminId,
            $or: [{ branchId: mainBranch._id }, { branchId: null }],
        }).lean(),
    ])

    const catMap = new Map()
    for (const cat of sourceCategories) {
        const created = await MenuCategory.create({
            adminId,
            branchId: targetBranchId,
            name: cat.name,
            slug: cat.slug,
            description: cat.description ?? '',
            imageUrl: cat.imageUrl ?? '',
            sortOrder: cat.sortOrder ?? 0,
            isActive: cat.isActive !== false,
        })
        catMap.set(String(cat._id), created)
    }

    if (sourceItems.length > 0) {
        await MenuItem.insertMany(
            sourceItems.map((it) => {
                const mappedCat = it.categoryId ? catMap.get(String(it.categoryId)) : null
                return {
                    adminId,
                    branchId: targetBranchId,
                    categoryId: mappedCat?._id ?? null,
                    category: mappedCat?.name ?? it.category ?? null,
                    name: it.name,
                    description: it.description ?? '',
                    imageUrl: it.imageUrl ?? '',
                    foodType: it.foodType ?? 'veg',
                    price: it.price ?? 0,
                    prepTimeMinutes: it.prepTimeMinutes ?? 15,
                    tags: it.tags ?? [],
                    isFeatured: Boolean(it.isFeatured),
                    // Independent branch availability: always start available in the new branch
                    isAvailable: true,
                    variants: (it.variants ?? []).map((v) => ({
                        name: v.name,
                        price: v.price,
                        isDefault: Boolean(v.isDefault),
                        isAvailable: true,
                    })),
                    customizationGroups: it.customizationGroups ?? [],
                    isCombo: Boolean(it.isCombo),
                    comboItems: it.comboItems ?? [],
                    discount: it.discount ?? { enabled: false },
                }
            }),
        )
    }

    return {
        categoriesCopied: sourceCategories.length,
        itemsCopied: sourceItems.length,
    }
}

/* -------------------------------------------------------------------
   Categories
-------------------------------------------------------------------- */

export async function listCategories(adminId, branchId) {
    const [categories, counts] = await Promise.all([
        MenuCategory.find({ adminId, branchId }).sort({ sortOrder: 1, name: 1 }),
        MenuItem.aggregate([
            { $match: { adminId, branchId } },
            { $group: { _id: '$categoryId', count: { $sum: 1 } } },
        ]),
    ])

    const countMap = new Map(counts.map((c) => [String(c._id), c.count]))
    return categories.map((cat) => ({
        ...cat.toClient(),
        itemCount: countMap.get(String(cat._id)) ?? 0,
    }))
}

export async function createCategory(adminId, branchId, body = {}) {
    await ensureBranchCategoryIndex()
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 80) {
        throw new HttpError(400, 'Category name is required (max 80 characters).')
    }

    const slug = toSlug(name)
    if (await MenuCategory.exists({ adminId, branchId, slug })) {
        throw new HttpError(409, `Category "${name}" already exists in this branch.`)
    }

    const category = await MenuCategory.create({
        adminId,
        branchId,
        name,
        slug,
        description:
            typeof body.description === 'string'
                ? body.description.trim().slice(0, 250)
                : '',
        sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
        isActive: body.isActive !== false,
    })

    return { ...category.toClient(), itemCount: 0 }
}

export async function updateCategory(adminId, categoryId, body = {}, actorBranchId = null) {
    assertObjectId(categoryId, 'category id')
    const category = await MenuCategory.findOne({
        _id: categoryId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!category) {
        throw new HttpError(404, 'Category not found.')
    }

    const previousName = category.name
    if (body.name !== undefined) {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!name || name.length > 80) {
            throw new HttpError(400, 'Category name is required (max 80 characters).')
        }
        const slug = toSlug(name)
        const conflict = await MenuCategory.findOne({
            adminId,
            branchId: category.branchId,
            slug,
            _id: { $ne: category._id },
        })
        if (conflict) {
            throw new HttpError(409, `Category "${name}" already exists.`)
        }
        category.name = name
        category.slug = slug
    }

    if (body.description !== undefined) {
        category.description = String(body.description ?? '').trim().slice(0, 250)
    }
    if (body.sortOrder !== undefined) {
        const order = Number(body.sortOrder)
        if (!Number.isFinite(order)) {
            throw new HttpError(400, 'sortOrder must be a number.')
        }
        category.sortOrder = order
    }
    if (body.isActive !== undefined) {
        category.isActive = Boolean(body.isActive)
    }

    await category.save()

    if (category.name !== previousName) {
        await MenuItem.updateMany(
            { adminId, categoryId: category._id },
            { $set: { category: category.name } },
        )
    }

    const itemCount = await MenuItem.countDocuments({
        adminId,
        categoryId: category._id,
    })
    return { ...category.toClient(), itemCount }
}

export async function deleteCategory(adminId, categoryId, actorBranchId = null) {
    assertObjectId(categoryId, 'category id')
    const category = await MenuCategory.findOneAndDelete({
        _id: categoryId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!category) {
        throw new HttpError(404, 'Category not found.')
    }
    await MenuItem.updateMany(
        { adminId, categoryId: category._id },
        { $set: { categoryId: null } },
    )
}

export async function seedDefaultCategories(adminId, branchId) {
    await ensureBranchCategoryIndex()
    const presets = [
        { name: 'Starter', sortOrder: 1 },
        { name: 'Main Course', sortOrder: 2 },
        { name: 'Pizza', sortOrder: 3 },
        { name: 'Roti', sortOrder: 4 },
        { name: 'Rice', sortOrder: 5 },
        { name: 'Deals', sortOrder: 6 },
    ]

    for (const preset of presets) {
        const slug = toSlug(preset.name)
        await MenuCategory.findOneAndUpdate(
            { adminId, branchId, slug },
            {
                $setOnInsert: {
                    adminId,
                    branchId,
                    name: preset.name,
                    slug,
                    sortOrder: preset.sortOrder,
                    isActive: true,
                },
            },
            { upsert: true },
        )
    }

    return listCategories(adminId, branchId)
}

/* -------------------------------------------------------------------
   Menu Items (Variants, Customizations, Combos, Timed Discounts)
-------------------------------------------------------------------- */

function normalizeVariants(raw) {
    if (!Array.isArray(raw)) return []
    const out = []
    for (const entry of raw) {
        if (!entry || typeof entry !== 'object') continue
        const name = typeof entry.name === 'string' ? entry.name.trim() : ''
        const price = Number(entry.price)
        if (!name || Number.isNaN(price) || price < 0) {
            throw new HttpError(400, 'Each variant must have a name and valid price.')
        }
        out.push({
            name: name.slice(0, 60),
            price,
            isDefault: Boolean(entry.isDefault),
            isAvailable: entry.isAvailable !== false,
        })
    }
    return out
}

function normalizeCustomizations(raw) {
    if (!Array.isArray(raw)) return []
    const groups = []
    for (const group of raw) {
        if (!group || typeof group !== 'object') continue
        const groupName = typeof group.name === 'string' ? group.name.trim() : ''
        if (!groupName) {
            throw new HttpError(400, 'Each customization group must have a name.')
        }
        const selectionType = VALID_SELECTION_TYPES.includes(group.selectionType)
            ? group.selectionType
            : 'single'
        const options = []
        if (Array.isArray(group.options)) {
            for (const opt of group.options) {
                if (!opt || typeof opt !== 'object') continue
                const optName = typeof opt.name === 'string' ? opt.name.trim() : ''
                const optPrice = Number(opt.price ?? 0)
                if (!optName || Number.isNaN(optPrice) || optPrice < 0) {
                    throw new HttpError(
                        400,
                        `Invalid option in customization group "${groupName}".`,
                    )
                }
                options.push({
                    name: optName.slice(0, 80),
                    price: optPrice,
                    isDefault: Boolean(opt.isDefault),
                    isAvailable: opt.isAvailable !== false,
                })
            }
        }
        groups.push({
            name: groupName.slice(0, 80),
            selectionType,
            required: Boolean(group.required),
            minSelect: Math.max(0, Number(group.minSelect) || 0),
            maxSelect: Math.max(1, Number(group.maxSelect) || Math.max(1, options.length || 5)),
            options,
        })
    }
    return groups
}

function normalizeComboItems(raw) {
    if (!Array.isArray(raw)) return []
    return raw
        .filter((entry) => entry && typeof entry === 'object' && entry.name?.trim())
        .map((entry) => ({
            itemId: entry.itemId || null,
            name: String(entry.name).trim().slice(0, 120),
            variantName: String(entry.variantName ?? '').trim().slice(0, 60),
            quantity: Math.max(1, parseInt(entry.quantity, 10) || 1),
        }))
}

function normalizeDiscount(raw) {
    if (!raw || typeof raw !== 'object') return { enabled: false }
    const enabled = Boolean(raw.enabled)
    const type = VALID_DISCOUNT_TYPES.includes(raw.type) ? raw.type : 'percentage'
    const value = Math.max(0, Number(raw.value) || 0)
    if (enabled && type === 'percentage' && value > 100) {
        throw new HttpError(400, 'Percentage discount cannot exceed 100%.')
    }
    const startsAt = raw.startsAt ? new Date(raw.startsAt) : null
    const endsAt = raw.endsAt ? new Date(raw.endsAt) : null
    if (startsAt && Number.isNaN(startsAt.getTime())) {
        throw new HttpError(400, 'Invalid discount start date.')
    }
    if (endsAt && Number.isNaN(endsAt.getTime())) {
        throw new HttpError(400, 'Invalid discount end date.')
    }
    if (startsAt && endsAt && endsAt < startsAt) {
        throw new HttpError(400, 'Discount end time must be after start time.')
    }
    return {
        enabled,
        type,
        value,
        label: String(raw.label ?? '').trim().slice(0, 80),
        startsAt,
        endsAt,
    }
}

async function resolveCategory(adminId, branchId, categoryId, categoryName) {
    if (categoryId) {
        assertObjectId(categoryId, 'categoryId')
        const cat = await MenuCategory.findOne({ _id: categoryId, adminId, branchId })
        if (!cat) throw new HttpError(400, 'Selected category does not exist in this branch.')
        return { categoryId: cat._id, category: cat.name }
    }
    if (typeof categoryName === 'string' && categoryName.trim()) {
        const trimmed = categoryName.trim().slice(0, 80)
        const cat = await MenuCategory.findOne({ adminId, branchId, slug: toSlug(trimmed) })
        return {
            categoryId: cat?._id ?? null,
            category: cat?.name ?? trimmed,
        }
    }
    return { categoryId: null, category: null }
}

export async function listItems(adminId, branchId, query = {}) {
    const search = parseStringQuery(query.search, 'search')
    const categoryId = parseStringQuery(query.categoryId, 'categoryId')
    const foodType = parseStringQuery(query.foodType, 'foodType')
    const isCombo = parseBooleanQuery(query.isCombo, 'isCombo')
    const hasOffer = parseBooleanQuery(query.hasOffer, 'hasOffer')
    const isAvailable = parseBooleanQuery(query.isAvailable, 'isAvailable')

    const filter = { adminId, branchId }

    if (search) {
        const rx = new RegExp(escapeRegExp(search), 'i')
        filter.$or = [{ name: rx }, { description: rx }, { category: rx }]
    }
    if (categoryId && categoryId !== 'all') {
        assertObjectId(categoryId, 'categoryId')
        filter.categoryId = categoryId
    }
    if (foodType && foodType !== 'all') {
        if (!VALID_FOOD_TYPES.includes(foodType)) {
            throw new HttpError(400, `Invalid foodType "${foodType}".`)
        }
        filter.foodType = foodType
    }
    if (isCombo !== undefined) filter.isCombo = isCombo
    if (hasOffer !== undefined) filter['discount.enabled'] = hasOffer
    if (isAvailable !== undefined) filter.isAvailable = isAvailable

    const items = await MenuItem.find(filter).sort({ createdAt: -1 })
    return items.map((item) => item.toClient())
}

function normalizeIngredients(raw) {
    if (!Array.isArray(raw)) return []
    const out = []
    for (const ing of raw) {
        if (!ing || !ing.inventoryItemId) continue
        const qty = Number(ing.quantityPerUnit)
        if (Number.isNaN(qty) || qty <= 0) continue
        out.push({
            inventoryItemId: String(ing.inventoryItemId),
            name: typeof ing.name === 'string' ? ing.name.trim().slice(0, 120) : '',
            quantityPerUnit: Math.round(qty * 1000) / 1000,
            unit: typeof ing.unit === 'string' ? ing.unit.trim().slice(0, 20) : '',
            variantName:
                typeof ing.variantName === 'string' ? ing.variantName.trim().slice(0, 80) : '',
            customizationOption:
                typeof ing.customizationOption === 'string'
                    ? ing.customizationOption.trim().slice(0, 80)
                    : '',
        })
    }
    return out.slice(0, 30)
}

export async function createItem(adminId, branchId, body = {}) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 120) {
        throw new HttpError(400, 'Dish name is required (max 120 characters).')
    }

    const variants = normalizeVariants(body.variants)
    let price = Number(body.price)
    if (variants.length > 0 && (body.price === undefined || body.price === '')) {
        price = Math.min(...variants.map((v) => v.price))
    }
    if (Number.isNaN(price) || price < 0) {
        throw new HttpError(400, 'A valid price (0 or greater) is required.')
    }

    const foodType = VALID_FOOD_TYPES.includes(body.foodType)
        ? body.foodType
        : 'veg'

    const [{ categoryId, category }, { imageUrl }] = await Promise.all([
        resolveCategory(adminId, branchId, body.categoryId, body.category),
        resolveItemImage(body.imageUrl, '', adminId),
    ])

    const item = await MenuItem.create({
        adminId,
        branchId,
        categoryId,
        category,
        name,
        description: String(body.description ?? '').trim().slice(0, 500),
        imageUrl,
        foodType,
        price,
        prepTimeMinutes: Math.max(0, Number(body.prepTimeMinutes) || 15),
        tags: Array.isArray(body.tags)
            ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10)
            : [],
        isFeatured: Boolean(body.isFeatured),
        isAvailable: body.isAvailable !== false,
        ingredients: normalizeIngredients(body.ingredients),
        variants,
        customizationGroups: normalizeCustomizations(body.customizationGroups),
        isCombo: Boolean(body.isCombo),
        comboItems: body.isCombo ? normalizeComboItems(body.comboItems) : [],
        discount: normalizeDiscount(body.discount),
    })

    return item.toClient()
}

export async function updateItem(adminId, itemId, body = {}, actorBranchId = null) {
    assertObjectId(itemId, 'item id')
    const item = await MenuItem.findOne({
        _id: itemId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!item) {
        throw new HttpError(404, 'Menu item not found.')
    }

    if (body.name !== undefined) {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!name || name.length > 120) {
            throw new HttpError(400, 'Dish name is required (max 120 characters).')
        }
        item.name = name
    }
    if (body.description !== undefined) {
        item.description = String(body.description ?? '').trim().slice(0, 500)
    }
    if (body.foodType !== undefined) {
        if (!VALID_FOOD_TYPES.includes(body.foodType)) {
            throw new HttpError(400, 'Invalid foodType.')
        }
        item.foodType = body.foodType
    }
    if (body.variants !== undefined) {
        item.variants = normalizeVariants(body.variants)
    }
    if (body.ingredients !== undefined) {
        item.ingredients = normalizeIngredients(body.ingredients)
    }
    if (body.price !== undefined) {
        const price = Number(body.price)
        if (Number.isNaN(price) || price < 0) {
            throw new HttpError(400, 'Price must be 0 or greater.')
        }
        item.price = price
    } else if (item.variants.length > 0 && body.variants !== undefined) {
        item.price = Math.min(...item.variants.map((v) => v.price))
    }

    if (body.prepTimeMinutes !== undefined) {
        item.prepTimeMinutes = Math.max(0, Number(body.prepTimeMinutes) || 0)
    }
    if (body.tags !== undefined) {
        item.tags = Array.isArray(body.tags)
            ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10)
            : []
    }
    if (body.isFeatured !== undefined) item.isFeatured = Boolean(body.isFeatured)
    if (body.isAvailable !== undefined && Boolean(body.isAvailable) !== item.isAvailable) {
        item.isAvailable = Boolean(body.isAvailable)
        // A person changed availability by hand, so inventory no longer controls it.
        item.autoDisabledByInventory = false
    }
    if (body.customizationGroups !== undefined) {
        item.customizationGroups = normalizeCustomizations(body.customizationGroups)
    }
    if (body.isCombo !== undefined) {
        item.isCombo = Boolean(body.isCombo)
    }
    if (body.comboItems !== undefined) {
        item.comboItems = item.isCombo ? normalizeComboItems(body.comboItems) : []
    }
    if (body.discount !== undefined) {
        item.discount = normalizeDiscount(body.discount)
    }
    if (body.categoryId !== undefined || body.category !== undefined) {
        const cat = await resolveCategory(adminId, item.branchId, body.categoryId, body.category)
        item.categoryId = cat.categoryId
        item.category = cat.category
    }

    let fileToDelete = null
    if (body.imageUrl !== undefined) {
        const img = await resolveItemImage(body.imageUrl, item.imageUrl, adminId)
        item.imageUrl = img.imageUrl
        fileToDelete = img.toDelete
    }

    await item.save()
    if (fileToDelete) await deleteLocalUpload(fileToDelete)

    return item.toClient()
}

export async function deleteItem(adminId, itemId, actorBranchId = null) {
    assertObjectId(itemId, 'item id')
    const item = await MenuItem.findOneAndDelete({
        _id: itemId,
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    })
    if (!item) {
        throw new HttpError(404, 'Menu item not found.')
    }
    if (item.imageUrl?.startsWith('/uploads/')) {
        await deleteLocalUpload(item.imageUrl)
    }
}

export async function bulkDeleteItems(adminId, itemIds, actorBranchId = null) {
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
        throw new HttpError(400, 'Select at least one menu item to delete.')
    }
    for (const id of itemIds) {
        assertObjectId(id, 'item id')
    }

    const filter = {
        _id: { $in: itemIds },
        adminId,
        ...(actorBranchId ? { branchId: actorBranchId } : {}),
    }
    const items = await MenuItem.find(filter).select('imageUrl')

    if (items.length === 0) {
        return { deletedCount: 0 }
    }

    await MenuItem.deleteMany(filter)

    const files = items
        .map((it) => it.imageUrl)
        .filter((url) => typeof url === 'string' && url.startsWith('/uploads/'))
    if (files.length > 0) {
        await Promise.all(files.map((filePath) => deleteLocalUpload(filePath)))
    }

    return { deletedCount: items.length }
}

/* -------------------------------------------------------------------
   Smart Dish Image Search (Google CSE if configured + filtered fallback)
-------------------------------------------------------------------- */

const BLOCKED_IMAGE_WORDS = [
    'easter',
    'clipart',
    'vector',
    'cartoon',
    'diagram',
    'logo',
    'icon',
    'flag',
    'map',
    'gem',
    'gems',
    'candy',
]

function isRelevantTitle(title, query) {
    const t = String(title || '').toLowerCase()
    if (!t) return false
    if (BLOCKED_IMAGE_WORDS.some((bad) => t.includes(bad))) return false

    const tokens = String(query)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3 && !['with', 'and', 'the', 'veg', 'non'].includes(w))

    if (tokens.length === 0) return true
    return tokens.some((tok) => t.includes(tok))
}

function isUsableImageUrl(url) {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
    const lower = url.toLowerCase()
    if (lower.endsWith('.svg') || lower.includes('.svg?')) return false
    if (BLOCKED_IMAGE_WORDS.some((bad) => lower.includes(bad))) return false
    return true
}

export async function searchDishImages(rawQuery) {
    const q = parseStringQuery(rawQuery, 'q')
    if (!q || q.length < 2) {
        throw new HttpError(400, 'Enter at least 2 characters to search dish images.')
    }

    const localCatalog = listLocalFoodImages()
    const exactLocal = findExactLocalFoodImage(q, localCatalog)
    const localMatches = findLocalFoodImageMatches(q, localCatalog, 6).map((entry) => ({
        url: entry.url,
        thumbUrl: entry.url,
        title: entry.baseName,
        source: 'local',
    }))

    if (exactLocal || localMatches.length >= 4) {
        return { query: q, images: localMatches }
    }

    const seen = new Set(localMatches.map((img) => img.url))
    const images = [...localMatches]

    const cseKey = process.env.GOOGLE_CSE_API_KEY
    const cseCx = process.env.GOOGLE_CSE_CX
    if (cseKey && cseCx) {
        try {
            const url =
                `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(cseKey)}` +
                `&cx=${encodeURIComponent(cseCx)}&searchType=image&imgType=photo` +
                `&imgSize=medium&num=10&safe=active` +
                `&q=${encodeURIComponent(`"${q}" food dish recipe`)}`
            const res = await fetch(url)
            if (res.ok) {
                const data = await res.json()
                const googleImages = (data.items ?? [])
                    .filter((it) => isUsableImageUrl(it.link) && !seen.has(it.link))
                    .map((it) => ({
                        url: it.link,
                        thumbUrl: it.image?.thumbnailLink || it.link,
                        title: it.title || q,
                        source: 'google',
                    }))
                if (googleImages.length > 0) {
                    return { query: q, images: [...images, ...googleImages].slice(0, 8) }
                }
            }
        } catch {
            // Fall through to free providers
        }
    }

    const [mealRes, wikiRes, commonsRes] = await Promise.allSettled([
        fetch(
            `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`,
        ).then((r) => (r.ok ? r.json() : null)),
        fetch(
            `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
                `&gsrsearch=${encodeURIComponent(`"${q}"`)}&gsrlimit=8` +
                `&prop=pageimages&piprop=thumbnail&pithumbsize=600&format=json&origin=*`,
        ).then((r) => (r.ok ? r.json() : null)),
        fetch(
            `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
                `&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8` +
                `&prop=imageinfo&iiprop=url|mime&iiurlwidth=600&format=json&origin=*`,
        ).then((r) => (r.ok ? r.json() : null)),
    ])

    if (mealRes.status === 'fulfilled' && Array.isArray(mealRes.value?.meals)) {
        for (const meal of mealRes.value.meals.slice(0, 6)) {
            if (
                !isUsableImageUrl(meal.strMealThumb) ||
                !isRelevantTitle(meal.strMeal, q) ||
                seen.has(meal.strMealThumb)
            ) {
                continue
            }
            seen.add(meal.strMealThumb)
            images.push({
                url: meal.strMealThumb,
                thumbUrl: meal.strMealThumb,
                title: meal.strMeal || q,
                source: 'mealdb',
            })
        }
    }

    if (wikiRes.status === 'fulfilled' && wikiRes.value?.query?.pages) {
        for (const page of Object.values(wikiRes.value.query.pages)) {
            const thumb = page?.thumbnail?.source
            if (
                !isUsableImageUrl(thumb) ||
                !isRelevantTitle(page.title, q) ||
                seen.has(thumb)
            ) {
                continue
            }
            seen.add(thumb)
            images.push({
                url: thumb,
                thumbUrl: thumb,
                title: page.title || q,
                source: 'wikipedia',
            })
        }
    }

    if (commonsRes.status === 'fulfilled' && commonsRes.value?.query?.pages) {
        for (const page of Object.values(commonsRes.value.query.pages)) {
            const info = page?.imageinfo?.[0]
            const imgUrl = info?.thumburl || info?.url
            if (
                !isUsableImageUrl(imgUrl) ||
                !isRelevantTitle(page.title, q) ||
                seen.has(imgUrl)
            ) {
                continue
            }
            seen.add(imgUrl)
            images.push({
                url: imgUrl,
                thumbUrl: imgUrl,
                title: String(page.title || q).replace(/^File:/i, ''),
                source: 'wikimedia',
            })
        }
    }

    return { query: q, images: images.slice(0, 8) }
}

/* -------------------------------------------------------------------
   AI Dish Description Generator (short bullet points)
-------------------------------------------------------------------- */

function buildFallbackBullets({
    name,
    category,
    foodType,
    variants,
    customizationGroups,
    isCombo,
    comboItems,
    variation = 0,
}) {
    const openers = [
        foodType === 'non_veg'
            ? `Rich non-veg ${name}${category ? ` from our ${category} kitchen` : ''}`
            : foodType === 'egg'
              ? `Freshly cooked ${name}${category ? ` in ${category}` : ''}`
              : foodType === 'vegan'
                ? `100% plant-based ${name}`
                : `Fresh vegetarian ${name}${category ? ` from ${category}` : ''}`,
        `Chef-crafted ${name} made fresh on every order`,
        `Signature ${name} bursting with authentic house flavors`,
    ]
    const closers = [
        'Served hot for dine-in, takeaway, and delivery',
        'Prepared with hand-picked ingredients and balanced spices',
        'Great for solo cravings or sharing at the table',
    ]

    const idx = Math.abs(Number(variation) || 0)
    const bullets = [`• ${openers[idx % openers.length]}`]

    if (isCombo && Array.isArray(comboItems) && comboItems.length > 0) {
        const bundled = comboItems
            .slice(0, 3)
            .map((c) => `${c.quantity || 1}x ${c.name}`)
            .join(', ')
        bullets.push(`• Value meal bundle with ${bundled}`)
    } else if (Array.isArray(variants) && variants.length > 0) {
        const sizes = variants.map((v) => v.name).filter(Boolean).slice(0, 4).join(', ')
        if (sizes) bullets.push(`• Available in ${sizes} portions`)
    } else {
        bullets.push(`• ${closers[(idx + 1) % closers.length]}`)
    }

    if (Array.isArray(customizationGroups) && customizationGroups.length > 0) {
        const customNames = customizationGroups
            .map((g) => g.name)
            .filter(Boolean)
            .slice(0, 2)
            .join(' & ')
        if (customNames) {
            bullets.push(`• Customizable with ${customNames}`)
        }
    } else {
        bullets.push(`• ${closers[idx % closers.length]}`)
    }

    return bullets.slice(0, 3).join('\n')
}

export async function generateDishDescription(body = {}) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length < 2) {
        throw new HttpError(400, 'Enter a dish name first to generate a description.')
    }

    const previousDescription =
        typeof body.previousDescription === 'string'
            ? body.previousDescription.trim()
            : ''
    const variation = Number(body.variation) || 0

    const apiKey = process.env.GEMINI_API_KEY
    if (apiKey) {
        try {
            const contextParts = [
                `Dish: ${name}`,
                body.category ? `Category: ${body.category}` : '',
                body.foodType ? `Type: ${body.foodType}` : '',
                Array.isArray(body.variants) && body.variants.length
                    ? `Sizes: ${body.variants.map((v) => v.name).filter(Boolean).join(', ')}`
                    : '',
                Array.isArray(body.customizationGroups) && body.customizationGroups.length
                    ? `Customizations: ${body.customizationGroups.map((g) => g.name).filter(Boolean).join(', ')}`
                    : '',
                body.isCombo && Array.isArray(body.comboItems) && body.comboItems.length
                    ? `Combo includes: ${body.comboItems.map((c) => `${c.quantity || 1}x ${c.name}`).join(', ')}`
                    : '',
            ]
                .filter(Boolean)
                .join('\n')

            const avoidRepeat = previousDescription
                ? `\nImportant: Write a completely fresh variation (#${variation + 1}) with different wording from this previous draft:\n${previousDescription}\n`
                : ''

            const prompt =
                `Write a short, appetizing restaurant menu description for this item in EXACTLY 3 short bullet points.\n` +
                `Rules: start each line with "• ", max 9 words per bullet, no intro, no markdown bolding.` +
                avoidRepeat +
                `\n\n${contextParts}`

            const descModel = process.env.GEMINI_DESCRIPTION_MODEL || 'gemini-3.5-flash-lite'
            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(descModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }],
                        generationConfig: {
                            temperature: previousDescription ? 0.95 : 0.75,
                            maxOutputTokens: 160,
                        },
                    }),
                },
            )

            if (res.ok) {
                const data = await res.json()
                const text =
                    data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? ''
                if (text) {
                    const lines = text
                        .split('\n')
                        .map((l) => l.trim().replace(/^[-*•]\s*/, '• '))
                        .filter((l) => l.startsWith('• '))
                        .slice(0, 3)
                    if (lines.length > 0) {
                        return { description: lines.join('\n'), source: 'gemini' }
                    }
                }
            }
        } catch {
            // Fall back to deterministic generator
        }
    }

    return {
        description: buildFallbackBullets(body),
        source: 'smart',
    }
}

/* -------------------------------------------------------------------
   AI Physical Menu Extractor (Image / PDF -> Draft JSON -> Bulk Import)
-------------------------------------------------------------------- */

const MENU_FILE_DATA_RE =
    /^data:(image\/(?:png|jpeg|jpg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i

async function mapWithConcurrency(items, concurrency, worker) {
    const results = new Array(items.length)
    let cursor = 0

    async function run() {
        while (cursor < items.length) {
            const idx = cursor++
            results[idx] = await worker(items[idx], idx)
        }
    }

    await Promise.all(
        Array.from({ length: Math.min(concurrency, items.length) }, () => run()),
    )
    return results
}

function sanitizeExtractedMenu(raw) {
    const rawItems = Array.isArray(raw?.items) ? raw.items : []
    const categorySet = new Set(
        (Array.isArray(raw?.categories) ? raw.categories : [])
            .map((c) => String(c ?? '').trim())
            .filter(Boolean),
    )

    const items = []
    for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') continue
        const name = typeof entry.name === 'string' ? entry.name.trim().slice(0, 120) : ''
        if (!name) continue

        const category =
            typeof entry.category === 'string' && entry.category.trim()
                ? entry.category.trim().slice(0, 80)
                : 'General'
        categorySet.add(category)

        const foodType = VALID_FOOD_TYPES.includes(entry.foodType)
            ? entry.foodType
            : 'veg'

        const variants = Array.isArray(entry.variants)
            ? entry.variants
                  .filter((v) => v && typeof v === 'object' && v.name?.trim())
                  .map((v, idx) => ({
                      name: String(v.name).trim().slice(0, 60),
                      price: Math.max(0, Number(v.price) || 0),
                      isDefault: idx === 0,
                      isAvailable: true,
                  }))
            : []

        let price = Number(entry.price)
        if (variants.length > 0 && (Number.isNaN(price) || price <= 0)) {
            price = Math.min(...variants.map((v) => v.price))
        }
        if (Number.isNaN(price) || price < 0) price = 0

        const description =
            typeof entry.description === 'string'
                ? entry.description.trim().slice(0, 500)
                : ''

        let customizationGroups = []
        if (Array.isArray(entry.customizationGroups) && entry.customizationGroups.length > 0) {
            try {
                customizationGroups = normalizeCustomizations(entry.customizationGroups)
            } catch {
                customizationGroups = []
            }
        }

        items.push({
            name,
            category,
            foodType,
            price,
            description,
            variants,
            customizationGroups,
            isCombo: Boolean(entry.isCombo),
            comboItems: [],
            imageUrl: '',
            imageCandidates: [],
        })
    }

    return {
        categories: [...categorySet],
        items,
    }
}

export async function extractMenuFromFile(body = {}) {
    const { fileDataUrl, autoFetchImages = true } = body
    const match = MENU_FILE_DATA_RE.exec(String(fileDataUrl ?? '').trim())
    if (!match) {
        throw new HttpError(
            400,
            'Please upload a valid menu image (PNG, JPG, WEBP) or PDF file.',
        )
    }

    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
        throw new HttpError(
            503,
            'GEMINI_API_KEY is not configured in server/.env. Add it to analyze menu images/PDFs.',
        )
    }

    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase()
    const base64Data = match[2]
    const model = process.env.GEMINI_MENU_MODEL || 'gemini-3.5-flash-lite'

    const instruction =
        `Extract the complete restaurant menu from this image or PDF into strict JSON.\n` +
        `Return ONLY a JSON object with shape:\n` +
        `{\n` +
        `  "categories": ["Starter", "Main Course", ...],\n` +
        `  "items": [\n` +
        `    {\n` +
        `      "name": "Dish name",\n` +
        `      "category": "Category name",\n` +
        `      "foodType": "veg" | "non_veg" | "egg" | "vegan",\n` +
        `      "price": 199,\n` +
        `      "description": "• Short bullet 1\\n• Short bullet 2",\n` +
        `      "variants": [{"name": "Half", "price": 140}, {"name": "Full", "price": 240}],\n` +
        `      "customizationGroups": [\n` +
        `        {\n` +
        `          "name": "Preparation Style",\n` +
        `          "selectionType": "single",\n` +
        `          "required": true,\n` +
        `          "options": [\n` +
        `            {"name": "Steam", "price": 0, "isDefault": true},\n` +
        `            {"name": "Fried", "price": 20},\n` +
        `            {"name": "Kurkure", "price": 40}\n` +
        `          ]\n` +
        `        },\n` +
        `        {\n` +
        `          "name": "Extra Toppings",\n` +
        `          "selectionType": "multiple",\n` +
        `          "required": false,\n` +
        `          "options": [{"name": "Extra Onion", "price": 15}, {"name": "Extra Cheese", "price": 40}]\n` +
        `        }\n` +
        `      ],\n` +
        `      "isCombo": false\n` +
        `    }\n` +
        `  ]\n` +
        `}\n` +
        `Rules:\n` +
        `- Infer foodType from dish names/symbols (chicken/mutton/fish/prawns -> non_veg, egg -> egg, paneer/veg/dal -> veg).\n` +
        `- If a dish has multiple sizes/portions (Regular/Medium/Large, Quarter/Half/Full, Small/Large), put them in "variants" and set "price" to the lowest variant price.\n` +
        `- If the menu shows preparation styles/types (e.g., Steam / Fried / Kurkure / Tandoori / Gravy / Dry) or extra toppings/add-ons (e.g., Onion, Extra Cheese, Mayo, Butter) with optional extra charges, put them in "customizationGroups" with the extra price (0 if included).\n` +
        `- Keep "description" to 2 short bullet points starting with "• ".\n` +
        `- Use numeric prices only (strip currency symbols like ₹ or $).`

    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [
                    {
                        parts: [
                            { text: instruction },
                            { inlineData: { mimeType, data: base64Data } },
                        ],
                    },
                ],
                generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 8192,
                    responseMimeType: 'application/json',
                },
            }),
        },
    )

    if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        const msg = errBody?.error?.message || `Gemini API failed (${res.status}).`
        throw new HttpError(502, `Could not analyze menu file: ${msg}`)
    }

    const data = await res.json()
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''

    let parsed
    try {
        parsed = JSON.parse(rawText)
    } catch {
        const jsonMatch = /\{[\s\S]*\}/.exec(rawText)
        if (!jsonMatch) {
            throw new HttpError(502, 'AI could not parse structured menu items from this file.')
        }
        try {
            parsed = JSON.parse(jsonMatch[0])
        } catch {
            throw new HttpError(502, 'AI returned incomplete menu JSON. Try a clearer image or fewer pages.')
        }
    }

    const extracted = sanitizeExtractedMenu(parsed)

    if (autoFetchImages && extracted.items.length > 0) {
        const localCatalog = listLocalFoodImages()
        const unmatchedItems = []

        // 1. Exact filename match in admin/public/food/
        for (const item of extracted.items) {
            const exact = findExactLocalFoodImage(item.name, localCatalog)
            if (exact) {
                item.imageUrl = exact.url
                item.imageCandidates = [
                    { url: exact.url, title: exact.baseName, source: 'local' },
                ]
            } else {
                unmatchedItems.push(item)
            }
        }

        // 2. AI close match (with token fallback) in admin/public/food/
        const stillUnmatched = []
        if (unmatchedItems.length > 0 && localCatalog.length > 0) {
            const aiMatches = await matchLocalFoodImagesWithAi(
                unmatchedItems.map((i) => i.name),
                localCatalog,
            )
            for (const item of unmatchedItems) {
                const closeMatch = aiMatches.get(item.name)
                if (closeMatch) {
                    item.imageUrl = closeMatch.url
                    item.imageCandidates = [
                        { url: closeMatch.url, title: closeMatch.baseName, source: 'local-ai' },
                    ]
                } else {
                    stillUnmatched.push(item)
                }
            }
        } else {
            stillUnmatched.push(...unmatchedItems)
        }

        // 3. Fallback to external image search ONLY when no close local image exists
        if (stillUnmatched.length > 0) {
            const itemsToFetch = stillUnmatched.slice(0, 25)
            await mapWithConcurrency(itemsToFetch, 4, async (item) => {
                try {
                    const found = await searchDishImages(item.name)
                    if (found.images.length > 0) {
                        item.imageUrl = found.images[0].url
                        item.imageCandidates = found.images.slice(0, 4)
                    }
                } catch {
                    // Ignore per-item image lookup failures
                }
            })
        }
    }

    return {
        model,
        categories: extracted.categories,
        items: extracted.items,
    }
}

export async function bulkImportMenu(adminId, branchId, body = {}) {
    const rawCategories = Array.isArray(body.categories) ? body.categories : []
    const rawItems = Array.isArray(body.items) ? body.items : []

    if (rawItems.length === 0) {
        throw new HttpError(400, 'Select at least one dish to import.')
    }

    const categoryMap = new Map()
    const allCategoryNames = new Set(
        rawCategories.map((c) => String(c ?? '').trim()).filter(Boolean),
    )
    for (const item of rawItems) {
        if (typeof item?.category === 'string' && item.category.trim()) {
            allCategoryNames.add(item.category.trim())
        }
    }

    let order = 1
    let importedCategoriesCount = 0
    for (const catName of allCategoryNames) {
        const slug = toSlug(catName)
        let cat = await MenuCategory.findOne({ adminId, branchId, slug })
        if (!cat) {
            cat = await MenuCategory.create({
                adminId,
                branchId,
                name: catName.slice(0, 80),
                slug,
                sortOrder: order++,
                isActive: true,
            })
            importedCategoriesCount += 1
        }
        categoryMap.set(slug, cat)
    }

    const createdItems = []
    for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') continue
        const name = typeof entry.name === 'string' ? entry.name.trim() : ''
        if (!name) continue

        const catName =
            typeof entry.category === 'string' && entry.category.trim()
                ? entry.category.trim()
                : null
        const catDoc = catName ? categoryMap.get(toSlug(catName)) : null

        const variants = normalizeVariants(entry.variants)
        let price = Number(entry.price)
        if (variants.length > 0 && (Number.isNaN(price) || price <= 0)) {
            price = Math.min(...variants.map((v) => v.price))
        }
        if (Number.isNaN(price) || price < 0) price = 0

        const { imageUrl } = await resolveItemImage(entry.imageUrl || '', '', adminId)

        const created = await MenuItem.create({
            adminId,
            branchId,
            categoryId: catDoc?._id ?? null,
            category: catDoc?.name ?? catName,
            name: name.slice(0, 120),
            description: String(entry.description ?? '').trim().slice(0, 500),
            imageUrl,
            foodType: VALID_FOOD_TYPES.includes(entry.foodType)
                ? entry.foodType
                : 'veg',
            price,
            prepTimeMinutes: Math.max(0, Number(entry.prepTimeMinutes) || 15),
            isAvailable: entry.isAvailable !== false,
            variants,
            customizationGroups: normalizeCustomizations(entry.customizationGroups),
            isCombo: Boolean(entry.isCombo),
            comboItems: entry.isCombo ? normalizeComboItems(entry.comboItems) : [],
            discount: normalizeDiscount(entry.discount),
        })

        createdItems.push(created.toClient())
    }

    const categories = await listCategories(adminId, branchId)
    return {
        importedCategoriesCount,
        importedItemsCount: createdItems.length,
        categories,
        items: createdItems,
    }
}
