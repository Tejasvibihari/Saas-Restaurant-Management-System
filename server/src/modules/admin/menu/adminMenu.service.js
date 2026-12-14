import Branch from '../../../models/admin/branch.model.js'
import MenuCategory from '../../../models/admin/menuCategory.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import {
    canonicalFoodTokens,
    listLocalFoodImages,
    LOCAL_STRONG_SCORE,
    matchLocalFoodImagesWithAi,
    normalizeFoodText,
    rankLocalFoodImages,
    scoreTokenMatch,
    tokenSimilarity,
} from '../../../services/localFoodImages.service.js'
import {
    deleteLocalUpload,
    saveBase64Image,
    saveRemoteImage,
} from '../../../services/upload.service.js'
import {
    AI_PROVIDERS,
    assertPremiumUnlocked,
    DEFAULT_AI_PROVIDER,
} from '../../../services/premiumAi.service.js'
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
    if (fileToDelete) await deleteLocalUpload(fileToDelete, adminId)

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
        await deleteLocalUpload(item.imageUrl, adminId)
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
        await Promise.all(files.map((filePath) => deleteLocalUpload(filePath, adminId)))
    }

    return { deletedCount: items.length }
}

/* -------------------------------------------------------------------
   Smart Dish Image Search
   1. Local library (server/public/food) ranked by fuzzy dish matching.
   2. Web search only when no local image is a confident match (or when the
      caller explicitly asks for more photos), with a cleaned, food-scoped
      query and strict relevance filtering of the results.
-------------------------------------------------------------------- */

const BLOCKED_IMAGE_WORDS = [
    'clipart', 'clip art', 'vector', 'cartoon', 'illustration', 'drawing', 'sketch',
    'diagram', 'logo', 'icon', 'emoji', 'sticker', 'flag', 'map', 'poster', 'banner',
    'menu card', 'signboard', 'storefront', 'restaurant interior', 'packaging', 'packet',
    'label', 'screenshot', 'portrait', 'actor', 'actress', 'film', 'movie', 'album',
    'song', 'station', 'village', 'temple', 'river', 'district', 'stamp', 'coin',
    'easter', 'gem', 'gems', 'candy crush', '.svg', '.pdf', '.gif', '.tif',
]

const INDO_CHINESE_TOKENS = new Set([
    'manchurian', 'schezwan', 'noodle', 'momo', 'chilli', 'spring', 'lollipop', 'hakka',
])
const WESTERN_TOKENS = new Set([
    'pizza', 'burger', 'pasta', 'sandwich', 'fries', 'garlicbread', 'waffle', 'donut',
    'brownie', 'coffee', 'shake', 'nachos', 'taco', 'cake', 'mojito',
])

function cleanDishWordsForQuery(name) {
    // Keep the dish's own words (real spellings search better than canonical
    // forms) but drop sizes, quantities, prices and marketing filler.
    const filler = new Set([
        'special', 'spl', 'classic', 'homemade', 'house', 'chef', 'chefs', 'signature',
        'famous', 'delicious', 'tasty', 'premium', 'deluxe', 'super', 'new', 'extra',
        'regular', 'large', 'small', 'medium', 'mini', 'jumbo', 'half', 'full', 'quarter',
        'qtr', 'plate', 'bowl', 'glass', 'cup', 'portion', 'pc', 'pcs', 'piece', 'pieces',
        'nos', 'ml', 'ltr', 'gm', 'gms', 'kg', 'inch', 'rs', 'inr', 'only', 'combo',
    ])
    return String(name ?? '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\b\d+\s*(?:pcs?|pieces?|nos?|ml|ltr|l|gms?|g|kg|inch(?:es)?|")\b/gi, ' ')
        .replace(/[₹$]|\brs\.?/gi, ' ')
        .replace(/[^\p{L}\p{N}\s&'-]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w && !filler.has(w.toLowerCase()) && !/^\d{3,}$/.test(w))
        .join(' ')
        .trim()
}

/**
 * Builds a precise web image query: cleaned dish words + cuisine hint + food
 * context, e.g. "Paneer Tikka Indian food dish".
 */
export function buildDishImageQuery(name, { category = '' } = {}) {
    const words = cleanDishWordsForQuery(name) || String(name ?? '').trim()
    const tokens = canonicalFoodTokens(`${words} ${category}`)
    let cuisine = 'Indian'
    if (tokens.some((t) => INDO_CHINESE_TOKENS.has(t))) cuisine = 'Indo-Chinese'
    else if (tokens.some((t) => WESTERN_TOKENS.has(t))) cuisine = ''
    return { words, query: [words, cuisine, 'food dish'].filter(Boolean).join(' ') }
}

function isUsableImageUrl(url) {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false
    const lower = url.toLowerCase()
    if (/\.(svg|gif|pdf|tiff?)(\?|$)/.test(lower)) return false
    if (BLOCKED_IMAGE_WORDS.some((bad) => lower.includes(bad.replace(/\s+/g, '_')))) return false
    return true
}

/** 0..1 relevance of a web result title for the dish (0 = reject). */
function webTitleRelevance(title, dishTokens) {
    const t = String(title || '').toLowerCase()
    if (!t || BLOCKED_IMAGE_WORDS.some((bad) => t.includes(bad))) return 0
    const titleTokens = canonicalFoodTokens(
        t.replace(/^file:/, '').replace(/\.(jpe?g|png|webp)$/, ''),
    )
    if (titleTokens.length === 0 || dishTokens.length === 0) return 0
    // Titles often carry extra words ("Paneer tikka at a dhaba in Delhi"), so
    // weigh how much of the DISH is covered, then apply the dish-type guard.
    let covered = 0
    for (const d of dishTokens) {
        if (titleTokens.some((x) => tokenSimilarity(d, x) >= 0.85)) covered++
    }
    const coverage = covered / dishTokens.length
    const guard = scoreTokenMatch(dishTokens, titleTokens)
    return coverage === 0 ? 0 : 0.6 * coverage + 0.4 * guard
}

function localImageResult({ entry, score }) {
    return {
        url: entry.url,
        thumbUrl: entry.url,
        title: entry.baseName,
        source: 'local',
        score,
        match: score >= LOCAL_STRONG_SCORE ? 'strong' : 'related',
    }
}

async function fetchJson(url) {
    const res = await fetch(url, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'RestaurantMenuImageFinder/1.0' },
    })
    return res.ok ? res.json() : null
}

/** Web image search with relevance filtering. Returns best-first results. */
async function searchWebDishImages(name, { category = '', limit = 8 } = {}) {
    const { words, query } = buildDishImageQuery(name, { category })
    const dishTokens = canonicalFoodTokens(words)
    if (!words || dishTokens.length === 0) return { query, images: [] }

    const seen = new Set()
    const scored = []
    const push = (url, thumbUrl, title, source, minRelevance = 0.5) => {
        if (!isUsableImageUrl(url) || seen.has(url)) return
        const relevance = webTitleRelevance(title, dishTokens)
        if (relevance < minRelevance) return
        seen.add(url)
        scored.push({
            url,
            thumbUrl: thumbUrl || url,
            title: String(title || words).replace(/^File:/i, '').replace(/\.(jpe?g|png|webp)$/i, ''),
            source,
            score: Math.round(relevance * 100) / 100,
        })
    }

    const cseKey = process.env.GOOGLE_CSE_API_KEY
    const cseCx = process.env.GOOGLE_CSE_CX
    if (cseKey && cseCx) {
        try {
            const data = await fetchJson(
                `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(cseKey)}` +
                    `&cx=${encodeURIComponent(cseCx)}&searchType=image&imgType=photo` +
                    `&imgSize=large&num=10&safe=active` +
                    `&q=${encodeURIComponent(`"${words}" ${query.slice(words.length)}`.trim())}`,
            )
            for (const it of data?.items ?? []) {
                // Google titles are page titles; be a little more lenient.
                push(it.link, it.image?.thumbnailLink, it.title, 'google', 0.34)
            }
        } catch {
            // Fall through to free providers
        }
    }

    if (scored.length < 4) {
        const [mealRes, wikiRes, commonsRes] = await Promise.allSettled([
            fetchJson(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(words)}`),
            fetchJson(
                `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
                    `&gsrsearch=${encodeURIComponent(`${words} dish`)}&gsrlimit=8` +
                    `&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json&origin=*`,
            ),
            fetchJson(
                `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
                    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${words} food filetype:bitmap`)}&gsrlimit=12` +
                    `&prop=imageinfo&iiprop=url|mime&iiurlwidth=640&format=json&origin=*`,
            ),
        ])

        if (mealRes.status === 'fulfilled') {
            for (const meal of (mealRes.value?.meals ?? []).slice(0, 6)) {
                push(meal.strMealThumb, `${meal.strMealThumb}/preview`, meal.strMeal, 'mealdb')
            }
        }
        if (wikiRes.status === 'fulfilled') {
            const pages = Object.values(wikiRes.value?.query?.pages ?? {}).sort(
                (a, b) => (a.index ?? 0) - (b.index ?? 0),
            )
            for (const page of pages) {
                push(page?.thumbnail?.source, page?.thumbnail?.source, page.title, 'wikipedia')
            }
        }
        if (commonsRes.status === 'fulfilled') {
            for (const page of Object.values(commonsRes.value?.query?.pages ?? {})) {
                const info = page?.imageinfo?.[0]
                if (info?.mime && !/^image\/(jpeg|png|webp)$/i.test(info.mime)) continue
                push(info?.thumburl || info?.url, info?.thumburl, page.title, 'wikimedia')
            }
        }
    }

    scored.sort((a, b) => b.score - a.score)
    return { query, images: scored.slice(0, limit) }
}

/**
 * GET /image-search?q=<dish>&category=<optional>&web=1&local=1
 * Local images come first. The web is searched only when no local image is a
 * confident match, or when `web=1` asks for more choices. `local=1` never
 * searches the web (used for instant suggestions while typing).
 */
export async function searchDishImages(rawQuery, options = {}) {
    const q = parseStringQuery(rawQuery, 'q')
    if (!q || q.length < 2) {
        throw new HttpError(400, 'Enter at least 2 characters to search dish images.')
    }
    const category = typeof options.category === 'string' ? options.category.trim().slice(0, 80) : ''
    const forceWeb = options.web === true || options.web === '1' || options.web === 'true'
    const localOnly = options.local === true || options.local === '1' || options.local === 'true'

    const ranked = rankLocalFoodImages(q, listLocalFoodImages(), { limit: 8 })
    const localImages = ranked.map(localImageResult)
    const hasStrongLocal = ranked.some((r) => r.score >= LOCAL_STRONG_SCORE)

    if (localOnly || (hasStrongLocal && !forceWeb)) {
        return {
            query: q,
            images: localImages,
            localCount: localImages.length,
            webSearched: false,
        }
    }

    const web = await searchWebDishImages(q, { category, limit: 8 })
    // Keep local suggestions first, but don't let weak ones crowd out good web photos.
    const shownLocal = hasStrongLocal ? localImages : localImages.slice(0, 4)
    return {
        query: q,
        searchQuery: web.query,
        images: [...shownLocal, ...web.images].slice(0, 12),
        localCount: shownLocal.length,
        webSearched: true,
    }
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
   AI Physical Menu Extractor (Image(s) / PDF -> clean draft -> Bulk Import)
   - Gemini structured output (JSON schema), one call per image and per
     page-range of long PDFs, run in parallel and merged.
   - Names, prices, sizes, categories and veg/non-veg are normalized and
     duplicates merged server-side, so the review screen starts clean.
   - Every dish gets the closest local image; the web is searched only for
     dishes without a confident local match.
-------------------------------------------------------------------- */

const MENU_FILE_DATA_RE =
    /^data:(image\/(?:png|jpeg|jpg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i
const MAX_MENU_FILES = 8
const MAX_MENU_BYTES = 11 * 1024 * 1024
const PDF_PAGES_PER_CALL = 2
const MAX_PDF_PAGES = 40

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

/** Best-effort PDF page count without a PDF library (0 when unknown). */
function countPdfPages(buffer) {
    const text = buffer.toString('latin1')
    const leafPages = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length
    let declared = 0
    for (const m of text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)) {
        declared = Math.max(declared, Number(m[1]) || 0)
    }
    for (const m of text.matchAll(/\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)) {
        declared = Math.max(declared, Number(m[1]) || 0)
    }
    return Math.min(MAX_PDF_PAGES * 5, Math.max(leafPages, declared))
}

const MENU_RESPONSE_SCHEMA = {
    type: 'OBJECT',
    properties: {
        items: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    name: { type: 'STRING' },
                    category: { type: 'STRING' },
                    description: { type: 'STRING' },
                    foodType: {
                        type: 'STRING',
                        enum: ['veg', 'non_veg', 'egg', 'vegan', 'unknown'],
                    },
                    price: { type: 'NUMBER', nullable: true },
                    variants: {
                        type: 'ARRAY',
                        items: {
                            type: 'OBJECT',
                            properties: {
                                name: { type: 'STRING' },
                                price: { type: 'NUMBER' },
                            },
                            required: ['name', 'price'],
                        },
                    },
                    addOns: {
                        type: 'ARRAY',
                        items: {
                            type: 'OBJECT',
                            properties: {
                                name: { type: 'STRING' },
                                price: { type: 'NUMBER' },
                            },
                            required: ['name'],
                        },
                    },
                    isCombo: { type: 'BOOLEAN' },
                },
                required: ['name', 'category', 'foodType'],
                propertyOrdering: [
                    'name', 'category', 'description', 'foodType', 'price', 'variants', 'addOns', 'isCombo',
                ],
            },
        },
    },
    required: ['items'],
}

function buildMenuExtractionPrompt({ pageRange, existingCategories }) {
    const scope = pageRange
        ? `Only extract dishes printed on PDF page${pageRange[0] === pageRange[1] ? '' : 's'} ${pageRange[0]}${pageRange[0] === pageRange[1] ? '' : `-${pageRange[1]}`}. Ignore all other pages.\n`
        : ''
    const known = existingCategories.length
        ? `The restaurant already uses these categories; reuse one when a section clearly matches: ${JSON.stringify(existingCategories.slice(0, 60))}.\n`
        : ''
    return (
        `You are digitizing a restaurant's printed menu (often Indian). ${scope}` +
        `Read the whole page carefully: menus have several columns and sections, so read each column top to bottom. ` +
        `Return every orderable dish or drink exactly once.\n\n` +
        `Field rules:\n` +
        `- name: the dish name as printed, without item numbers/codes, prices, sizes, quantities or "(Veg)". ` +
        `Write well-known dishes with their standard, most common spelling (e.g. "Panir" -> "Paneer", "Biriyani" -> "Biryani", ` +
        `"Makhni" -> "Makhani", "Lollypop" -> "Lollipop", "Lacha" -> "Laccha") and fix OCR mistakes, but never turn a dish into a different one.\n` +
        `- category: the section heading the dish appears under (e.g. "Starters", "Main Course", "Breads", "Beverages"). ` +
        `If a heading is split into veg/non-veg sub-headings, include it (e.g. "Veg Starters"). If there is no heading, pick a short common category.\n` +
        known +
        `- description: only the text printed on the menu for that dish (ingredients, notes). Use "" if none. Never invent text.\n` +
        `- foodType: use the veg/non-veg marks (green dot/square = veg, red or brown dot/triangle = non_veg) or the section heading. ` +
        `Chicken, mutton, lamb, fish, prawn, keema, meat = non_veg. Egg dishes = egg. Otherwise veg. Use "unknown" only when it truly cannot be told.\n` +
        `- price: the number only (strip ₹, Rs, INR, "/-" and commas). Use null if no price is printed.\n` +
        `- variants: when a dish has more than one price for sizes or styles (price columns such as Half/Full, Qtr/Half/Full, Small/Medium/Large, ` +
        `Regular/Large, 6"/9", Steam/Fried/Kurkure, 2 pcs/4 pcs), add one variant per price using the column header or label as the name, ` +
        `and set price to the lowest of them. A price-column header printed once at the top of a section applies to every dish in that section. ` +
        `With a single price, variants is [].\n` +
        `- addOns: extras with their own price listed for the dish or its section (e.g. "Extra Cheese +30"); otherwise [].\n` +
        `- isCombo: true only for meals, thalis or combos that bundle several items.\n` +
        `- Skip restaurant name, addresses, phone numbers, taxes, timings, offers and other non-dish text.\n` +
        `- Never invent dishes or prices, and never repeat a dish.`
    )
}

function salvageTruncatedItems(rawText) {
    // Recover complete items from JSON cut off by the output token limit.
    const start = rawText.indexOf('[')
    if (start === -1) return null
    const lastClose = rawText.lastIndexOf('}')
    for (let end = lastClose; end > start; end = rawText.lastIndexOf('}', end - 1)) {
        try {
            const arr = JSON.parse(`${rawText.slice(start, end + 1)}]`)
            if (Array.isArray(arr)) return { items: arr }
        } catch {
            // keep shrinking
        }
    }
    return null
}

async function callGeminiMenuExtraction({ apiKey, model, part, prompt, useSchema = true }) {
    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(180_000),
            body: JSON.stringify({
                contents: [{ parts: [part, { text: prompt }] }],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 32768,
                    responseMimeType: 'application/json',
                    ...(useSchema ? { responseSchema: MENU_RESPONSE_SCHEMA } : {}),
                },
            }),
        },
    )

    if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        const msg = errBody?.error?.message || `Gemini API failed (${res.status}).`
        // Some models reject response schemas; retry once with the prompt alone.
        if (useSchema && res.status === 400 && /schema|response_schema|responseSchema/i.test(msg)) {
            return callGeminiMenuExtraction({ apiKey, model, part, prompt, useSchema: false })
        }
        const error = new HttpError(502, `Could not analyze menu file: ${msg}`)
        error.retryable = res.status === 429 || res.status >= 500
        throw error
    }

    const data = await res.json()
    const candidate = data?.candidates?.[0]
    const rawText = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('')

    try {
        return JSON.parse(rawText)
    } catch {
        const objMatch = /\{[\s\S]*\}/.exec(rawText)
        if (objMatch) {
            try {
                return JSON.parse(objMatch[0])
            } catch {
                // fall through to salvage
            }
        }
        const salvaged = salvageTruncatedItems(rawText)
        if (salvaged) return salvaged
        throw new HttpError(502, 'AI returned incomplete menu data. Try a clearer image or fewer pages.')
    }
}

/** Gemini's schema dialect -> standard JSON Schema (for OpenAI structured output). */
function toJsonSchema(node) {
    if (Array.isArray(node)) return node.map(toJsonSchema)
    if (!node || typeof node !== 'object') return node
    const out = {}
    for (const [key, value] of Object.entries(node)) {
        if (key === 'propertyOrdering' || key === 'nullable') continue
        if (key === 'type') out.type = String(value).toLowerCase()
        else if (key === 'properties') {
            out.properties = Object.fromEntries(
                Object.entries(value).map(([k, v]) => [k, toJsonSchema(v)]),
            )
        } else out[key] = toJsonSchema(value)
    }
    if (node.nullable) out.type = [out.type, 'null']
    return out
}

const OPENAI_MENU_JSON_SCHEMA = toJsonSchema(MENU_RESPONSE_SCHEMA)

/** Turns a menu file into a Responses API content part. */
function toOpenAiPart(file, index) {
    const dataUrl = `data:${file.mimeType};base64,${file.data}`
    if (file.mimeType === 'application/pdf') {
        return { type: 'input_file', filename: `menu-${index + 1}.pdf`, file_data: dataUrl }
    }
    return { type: 'input_image', image_url: dataUrl, detail: 'high' }
}

async function callOpenAiMenuExtraction({ apiKey, model, part, prompt, useSchema = true }) {
    const res = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(180_000),
        body: JSON.stringify({
            model,
            input: [
                {
                    role: 'user',
                    content: [
                        part,
                        {
                            type: 'input_text',
                            text: `${prompt}\n\nReply with JSON only, in the form {"items": [...]}.`,
                        },
                    ],
                },
            ],
            max_output_tokens: 32768,
            text: {
                format: useSchema
                    ? {
                          type: 'json_schema',
                          name: 'menu_items',
                          strict: false,
                          schema: OPENAI_MENU_JSON_SCHEMA,
                      }
                    : { type: 'json_object' },
            },
        }),
    })

    if (!res.ok) {
        const errBody = await res.json().catch(() => null)
        const msg = errBody?.error?.message || `OpenAI API failed (${res.status}).`
        // Some models reject JSON schemas; retry once in plain JSON mode.
        if (useSchema && res.status === 400 && /schema|json_schema|text\.format/i.test(msg)) {
            return callOpenAiMenuExtraction({ apiKey, model, part, prompt, useSchema: false })
        }
        const error = new HttpError(502, `Could not analyze menu file: ${msg}`)
        error.retryable = res.status === 429 || res.status >= 500
        throw error
    }

    const data = await res.json()
    const rawText = (Array.isArray(data?.output) ? data.output : [])
        .filter((o) => o?.type === 'message')
        .flatMap((o) => (Array.isArray(o.content) ? o.content : []))
        .filter((c) => c?.type === 'output_text')
        .map((c) => c.text ?? '')
        .join('')

    if (!rawText) {
        const refusal = (data?.output ?? [])
            .flatMap((o) => o?.content ?? [])
            .find((c) => c?.type === 'refusal')
        throw new HttpError(
            502,
            refusal?.refusal
                ? `ChatGPT could not read this menu: ${refusal.refusal}`
                : 'ChatGPT returned no menu data. Try a clearer image.',
        )
    }

    try {
        return JSON.parse(rawText)
    } catch {
        const objMatch = /\{[\s\S]*\}/.exec(rawText)
        if (objMatch) {
            try {
                return JSON.parse(objMatch[0])
            } catch {
                // fall through to salvage
            }
        }
        const salvaged = salvageTruncatedItems(rawText)
        if (salvaged) return salvaged
        throw new HttpError(502, 'AI returned incomplete menu data. Try a clearer image or fewer pages.')
    }
}

/* ----------------------- Normalization helpers ----------------------- */

const LOWER_TITLE_WORDS = new Set(['a', 'an', 'and', 'or', 'of', 'with', 'in', 'on', 'the', 'ka', 'ki', 'ke', 'do', 'e', 'n'])

function toTitleCase(text) {
    return text
        .split(' ')
        .map((word, idx) => {
            if (!word) return word
            const lower = word.toLowerCase()
            if (idx > 0 && LOWER_TITLE_WORDS.has(lower)) return lower
            // Keep short consonant-only acronyms such as BBQ, KFC, BLT.
            if (/^[A-Z]{2,4}$/.test(word) && !/[AEIOU]/.test(word)) return word
            return lower.replace(/(^|[-/(])(\p{L})/gu, (_, p, c) => p + c.toUpperCase())
        })
        .join(' ')
}

function smartCase(text) {
    const letters = text.replace(/[^\p{L}]/gu, '')
    const isAllUpper = letters && letters === letters.toUpperCase()
    const isAllLower = letters && letters === letters.toLowerCase()
    if (isAllUpper || isAllLower) return toTitleCase(text)
    // Mixed case: only capitalise the first letter of each word.
    return text.replace(/(^|\s)(\p{Ll})/gu, (_, s, c) => s + c.toUpperCase())
}

export function cleanDishName(raw) {
    let name = String(raw ?? '')
        .replace(/[–—]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
    // Leading item codes: "12.", "A3)", "#7 -", "(14)"
    name = name.replace(/^(?:#?\(?[A-Za-z]?\d{1,3}[a-z]?\)?[.):\-]?\s+)/, '')
    // Trailing prices: "... ₹ 120", "... Rs.99", "... 120/-", "... .... 120"
    // (a bare trailing number is kept: "Chicken 65" is a dish name)
    name = name
        .replace(/\s*[-:|]?\s*(?:₹|rs\.?|inr)\s*\d+(?:[.,]\d+)?\s*(?:\/-)?\s*$/i, '')
        .replace(/\s*[-:|]?\s*\d+(?:[.,]\d+)?\s*\/-\s*$/, '')
        .replace(/\s*(?:\.{2,}|_{2,}|-{2,})\s*\d+(?:[.,]\d+)?\s*$/, '')
    // Parenthetical sizes / counts / veg marks: "(6 pcs)", "(Half)", "(Veg)"
    name = name.replace(
        /\s*\((?:\s*\d+\s*(?:pcs?|pieces?|nos?|ml|gm?s?|inch(?:es)?)|half|full|small|medium|large|regular|veg|non[\s-]?veg|v|nv|new|spl|special|bestseller|chef'?s special)\s*\)/gi,
        '',
    )
    name = name
        .replace(/^[\s\-–•*.:|]+|[\s\-–•*.:|,]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    return smartCase(name).slice(0, 120)
}

function cleanCategoryName(raw) {
    const name = String(raw ?? '')
        .replace(/[–—]/g, '-')
        .replace(/^[\s\-–•*.:|]+|[\s\-–•*.:|,]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    return name ? smartCase(name).slice(0, 80) : ''
}

function categoryKey(name) {
    return canonicalFoodTokens(name).sort().join(' ') || normalizeFoodText(name)
}

export function parseMenuPrice(value) {
    if (value === null || value === undefined || value === '') return null
    if (typeof value === 'number') {
        return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null
    }
    const str = String(value)
        .replace(/[₹$]|rs\.?|inr|\/-/gi, '')
        .replace(/(\d),(\d{2,3})\b/g, '$1$2')
    const m = /\d+(?:\.\d+)?/.exec(str)
    if (!m) return null
    const n = Number(m[0])
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

const NON_VEG_RE = /\b(chicken|chiken|murg|murgh|mutton|gosht|lamb|goat|keema|kheema|fish|machli|machhi|prawns?|shrimps?|jhinga|crab|lobster|meat|bacon|ham|pepperoni|salami|sausage|beef|pork|tuna|salmon|boti|nalli|nihari|rogan josh)\b/i
const EGG_RE = /\b(eggs?|anda|ande|omelet+e?|bhurji)\b/i
const VEG_NAME_RE = /^(?:veg|veggie|vegetable|paneer|aloo|gobi|dal|chana|rajma|mushroom|soya)\b/i

function resolveFoodType(aiType, name, category) {
    const text = `${name} ${category}`
    if (NON_VEG_RE.test(name)) return 'non_veg'
    if (EGG_RE.test(name)) return 'egg'
    if (aiType === 'vegan') return 'vegan'
    if (aiType === 'non_veg' || aiType === 'egg') {
        // The AI may follow a "Non-Veg" heading for a plainly veg dish name.
        return VEG_NAME_RE.test(name) ? 'veg' : aiType
    }
    if (aiType === 'veg') return 'veg'
    if (/\bnon[\s-]?veg/i.test(category)) return 'non_veg'
    return NON_VEG_RE.test(text) ? 'non_veg' : 'veg'
}

function normalizeExtractedVariants(rawVariants) {
    if (!Array.isArray(rawVariants)) return []
    const seen = new Set()
    const out = []
    for (const v of rawVariants) {
        if (!v || typeof v !== 'object') continue
        const name = cleanCategoryName(v.name).slice(0, 60)
        const price = parseMenuPrice(v.price)
        if (!name || price === null) continue
        const key = name.toLowerCase()
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ name, price, isDefault: false, isAvailable: true })
    }
    if (out.length > 0) out[0].isDefault = true
    return out
}

function normalizeAddOns(rawAddOns) {
    if (!Array.isArray(rawAddOns)) return []
    const options = []
    const seen = new Set()
    for (const a of rawAddOns) {
        if (!a || typeof a !== 'object') continue
        const name = cleanCategoryName(a.name).slice(0, 80)
        if (!name || seen.has(name.toLowerCase())) continue
        seen.add(name.toLowerCase())
        options.push({ name, price: parseMenuPrice(a.price) ?? 0, isDefault: false, isAvailable: true })
    }
    if (options.length === 0) return []
    return [
        {
            name: 'Add-ons',
            selectionType: 'multiple',
            required: false,
            minSelect: 0,
            maxSelect: options.length,
            options,
        },
    ]
}

function legacyCustomizations(entry) {
    if (!Array.isArray(entry?.customizationGroups) || entry.customizationGroups.length === 0) return []
    try {
        return normalizeCustomizations(entry.customizationGroups)
    } catch {
        return []
    }
}

function itemInfoScore(item) {
    return (
        (item.price > 0 ? 2 : 0) +
        item.variants.length +
        (item.description ? 1 : 0) +
        item.customizationGroups.length
    )
}

/**
 * Cleans raw AI rows: names, categories, prices, sizes, veg/non-veg, and
 * merges duplicates (same dish seen twice, e.g. across PDF pages).
 */
export function sanitizeExtractedMenu(raw, { existingCategories = [] } = {}) {
    const rawItems = Array.isArray(raw?.items) ? raw.items : []

    // Category names: reuse existing restaurant categories when equivalent.
    const categoryByKey = new Map()
    for (const name of existingCategories) {
        const clean = String(name ?? '').trim()
        if (clean) categoryByKey.set(categoryKey(clean), clean)
    }
    const usedCategories = []
    const resolveCategory = (rawCat) => {
        const clean = cleanCategoryName(rawCat) || 'General'
        const key = categoryKey(clean)
        if (!categoryByKey.has(key)) categoryByKey.set(key, clean)
        const finalName = categoryByKey.get(key)
        if (!usedCategories.includes(finalName)) usedCategories.push(finalName)
        return finalName
    }

    const items = []
    const byKey = new Map()
    for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') continue
        const name = cleanDishName(entry.name)
        if (!name || name.length < 2 || !/\p{L}/u.test(name)) continue

        const category = resolveCategory(entry.category)
        const variants = normalizeExtractedVariants(entry.variants)
        let price = parseMenuPrice(entry.price)

        // One "variant" is just the price.
        if (variants.length === 1) {
            if (price === null || price === 0) price = variants[0].price
            variants.length = 0
        }
        if (variants.length > 0) {
            price = Math.min(...variants.map((v) => v.price))
        }

        const description =
            typeof entry.description === 'string'
                ? entry.description.replace(/\s+/g, ' ').trim().slice(0, 500)
                : ''

        const customizationGroups = [
            ...normalizeAddOns(entry.addOns),
            ...legacyCustomizations(entry),
        ]

        const item = {
            name,
            category,
            foodType: resolveFoodType(entry.foodType, name, category),
            price: price ?? 0,
            needsPrice: price === null || price === 0,
            description,
            variants,
            customizationGroups,
            isCombo: Boolean(entry.isCombo),
            comboItems: [],
            imageUrl: '',
            imageCandidates: [],
            imageSource: 'none',
            imageScore: 0,
        }

        // Duplicate detection: same canonical dish name (word order ignored).
        const nameKey = canonicalFoodTokens(name).sort().join(' ') || name.toLowerCase()
        const existing = byKey.get(nameKey)
        if (existing) {
            const samePrice =
                existing.price === item.price || existing.needsPrice || item.needsPrice
            const sameCategory = categoryKey(existing.category) === categoryKey(item.category)
            if (samePrice || sameCategory) {
                if (itemInfoScore(item) > itemInfoScore(existing)) {
                    Object.assign(existing, { ...item, category: existing.category })
                }
                continue
            }
        }
        byKey.set(nameKey, item)
        items.push(item)
    }

    const categories = usedCategories.filter((c) => items.some((it) => it.category === c))
    return { categories, items }
}

/* ----------------------- Image assignment ----------------------- */

function setItemImage(item, { url, source, score }, candidates) {
    item.imageUrl = url
    item.imageSource = source
    item.imageScore = Math.round((score ?? 0) * 100) / 100
    const seen = new Set()
    item.imageCandidates = candidates
        .filter((c) => c?.url && !seen.has(c.url) && seen.add(c.url))
        .slice(0, 6)
}

async function assignImagesToExtractedItems(items) {
    const catalog = listLocalFoodImages()
    const needsHelp = []

    // 1. Fuzzy local match.
    for (const item of items) {
        const ranked = catalog.length ? rankLocalFoodImages(item.name, catalog, { limit: 6 }) : []
        item._local = ranked
        const top = ranked[0]
        if (top && top.score >= LOCAL_STRONG_SCORE) {
            setItemImage(
                item,
                { url: top.entry.url, source: 'local', score: top.score },
                ranked.map(localImageResult),
            )
        } else {
            needsHelp.push(item)
        }
    }

    // 2. AI second opinion against the same local library (validated by the fuzzy guard).
    const stillUnmatched = []
    if (needsHelp.length > 0 && catalog.length > 0) {
        const aiMatches = await matchLocalFoodImagesWithAi(
            needsHelp.map((i) => i.name),
            catalog,
        )
        for (const item of needsHelp) {
            const pick = aiMatches.get(item.name)
            if (pick && pick.score >= 0.45) {
                setItemImage(
                    item,
                    { url: pick.entry.url, source: 'local', score: pick.score },
                    [localImageResult(pick), ...item._local.map(localImageResult)],
                )
            } else {
                stillUnmatched.push(item)
            }
        }
    } else {
        stillUnmatched.push(...needsHelp)
    }

    // 3. Web search only for dishes with no good local image.
    const toFetch = stillUnmatched.slice(0, 40)
    await mapWithConcurrency(toFetch, 4, async (item) => {
        let web = []
        try {
            web = (await searchWebDishImages(item.name, { category: item.category, limit: 4 })).images
        } catch {
            web = []
        }
        const local = item._local.map(localImageResult)
        if (web.length > 0) {
            setItemImage(item, { url: web[0].url, source: 'web', score: web[0].score }, [...web, ...local])
        } else if (item._local[0] && item._local[0].score >= 0.5) {
            const top = item._local[0]
            setItemImage(item, { url: top.entry.url, source: 'local', score: top.score }, local)
        } else {
            item.imageCandidates = local
        }
    })

    for (const item of items) delete item._local
}

export async function extractMenuFromFile(body = {}, { adminId } = {}) {
    const { autoFetchImages = true } = body
    const providerId = body.aiProvider ? String(body.aiProvider) : DEFAULT_AI_PROVIDER
    const provider = AI_PROVIDERS[providerId]
    if (!provider) {
        throw new HttpError(400, 'Unknown AI model. Choose Gemini or ChatGPT.')
    }
    // Premium models need a valid PIN unlock before anything else happens.
    if (provider.premium) {
        await assertPremiumUnlocked(adminId, body.aiUnlockToken)
    }
    const rawFiles = Array.isArray(body.fileDataUrls) && body.fileDataUrls.length
        ? body.fileDataUrls
        : [body.fileDataUrl]

    if (rawFiles.length > MAX_MENU_FILES) {
        throw new HttpError(400, `Upload at most ${MAX_MENU_FILES} files at a time.`)
    }

    const files = []
    let totalBytes = 0
    for (const raw of rawFiles) {
        const match = MENU_FILE_DATA_RE.exec(String(raw ?? '').trim())
        if (!match) {
            throw new HttpError(400, 'Please upload valid menu images (PNG, JPG, WEBP) or PDF files.')
        }
        const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase()
        const bytes = Math.floor((match[2].length * 3) / 4)
        totalBytes += bytes
        files.push({ mimeType, data: match[2] })
    }
    if (totalBytes > MAX_MENU_BYTES) {
        throw new HttpError(413, 'Menu files are too large together. Keep the total under 10 MB.')
    }

    const isOpenAi = provider.id === 'openai'
    const apiKey = process.env[provider.envKey]
    if (!apiKey) {
        throw new HttpError(
            503,
            `${provider.envKey} is not configured in server/.env. Add it to analyze menu images/PDFs with ${provider.label}.`,
        )
    }
    const model = isOpenAi
        ? process.env.OPENAI_MENU_MODEL || 'gpt-4.1'
        : process.env.GEMINI_MENU_MODEL || 'gemini-3.5-flash-lite'
    const callExtraction = isOpenAi ? callOpenAiMenuExtraction : callGeminiMenuExtraction
    const existingCategories = (Array.isArray(body.existingCategories) ? body.existingCategories : [])
        .map((c) => (typeof c === 'string' ? c : c?.name))
        .filter((c) => typeof c === 'string' && c.trim())
        .map((c) => c.trim().slice(0, 80))

    // One job per image, and per page range for long PDFs (keeps each answer
    // short enough to never be cut off, and runs in parallel).
    const jobs = []
    for (const [fileIndex, file] of files.entries()) {
        const part = isOpenAi
            ? toOpenAiPart(file, fileIndex)
            : { inlineData: { mimeType: file.mimeType, data: file.data } }
        if (file.mimeType === 'application/pdf') {
            const pages = Math.min(MAX_PDF_PAGES, countPdfPages(Buffer.from(file.data, 'base64')))
            if (pages > PDF_PAGES_PER_CALL) {
                for (let start = 1; start <= pages; start += PDF_PAGES_PER_CALL) {
                    jobs.push({ part, pageRange: [start, Math.min(pages, start + PDF_PAGES_PER_CALL - 1)] })
                }
                continue
            }
        }
        jobs.push({ part, pageRange: null })
    }

    const results = await mapWithConcurrency(jobs, 4, async (job) => {
        const prompt = buildMenuExtractionPrompt({ pageRange: job.pageRange, existingCategories })
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                return { ok: true, data: await callExtraction({ apiKey, model, part: job.part, prompt }) }
            } catch (err) {
                if (attempt === 0 && err?.retryable) {
                    await new Promise((r) => setTimeout(r, 1500))
                    continue
                }
                return { ok: false, error: err }
            }
        }
        return { ok: false, error: new HttpError(502, 'Could not analyze menu file.') }
    })

    const succeeded = results.filter((r) => r.ok)
    if (succeeded.length === 0) {
        throw results[0]?.error instanceof HttpError
            ? results[0].error
            : new HttpError(502, 'Could not analyze this menu file.')
    }

    const mergedRaw = { items: succeeded.flatMap((r) => (Array.isArray(r.data?.items) ? r.data.items : [])) }
    const extracted = sanitizeExtractedMenu(mergedRaw, { existingCategories })

    if (autoFetchImages && extracted.items.length > 0) {
        await assignImagesToExtractedItems(extracted.items)
    }

    return {
        provider: provider.id,
        model,
        pagesAnalyzed: jobs.length,
        failedParts: results.length - succeeded.length,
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
