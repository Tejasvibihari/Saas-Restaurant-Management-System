import express from 'express'
import Admin from '../../models/admin/admin.model.js'
import AdminSetting from '../../models/admin/adminSetting.model.js'
import Branch from '../../models/admin/branch.model.js'
import MenuCategory from '../../models/admin/menuCategory.model.js'
import MenuItem from '../../models/admin/menuItem.model.js'
import Table from '../../models/admin/table.model.js'
import SuperSetting from '../../models/superAdmin/superSetting.model.js'
import { assertObjectId, HttpError } from '../../utils/http.js'

const router = express.Router()

const DEFAULT_THEME = {
    preset: 'classic',
    primaryColor: '#165823',
    secondaryColor: '#f59e0b',
    backgroundColor: '#f8fafc',
    surfaceColor: '#ffffff',
    textColor: '#0f172a',
}

/**
 * The one logo customers see, on the menu and the splash screen: the square
 * logo unless the owner picked another. A logo that was never uploaded falls
 * back to the others, so the menu is not left blank. `splashLogoUrl` is the
 * branch's own splash logo from before the two settings were merged: it is only
 * used while the restaurant has no logo in its settings.
 * `wide` tells the customer app not to crop the logo to a square.
 */
function resolveCustomerLogo(appearance = {}, splashLogoUrl = '') {
    const choice = appearance.customerLogo || 'square'
    if (choice === 'none') return { url: '', wide: false }

    const square = appearance.squareLogoUrl
    const horizontal = appearance.horizontalLogoUrl
    const icon = appearance.iconLogoUrl
    const picked = { square, horizontal, icon }[choice]
    const url =
        picked || square || icon || appearance.logoUrl || horizontal || splashLogoUrl || ''
    return { url, wide: Boolean(url) && url === horizontal }
}

/**
 * Public QR menu endpoint:
 * GET /api/v1/public/menu/branch?branchId=...&token=...
 * Requires a valid table/takeaway QR token so direct URL access is blocked.
 */
router.get('/branch', async (request, response) => {
    const branchId =
        typeof request.query.branchId === 'string'
            ? request.query.branchId.trim()
            : ''
    const token =
        typeof request.query.token === 'string'
            ? request.query.token.trim()
            : ''

    if (!token) {
        throw new HttpError(403, 'A valid table or takeaway QR code is required.')
    }

    if (branchId) {
        assertObjectId(branchId, 'branchId')
    }

    const table = await Table.findOne({
        qrToken: token,
        ...(branchId ? { branchId } : {}),
    }).lean()

    if (!table) {
        throw new HttpError(404, 'Invalid or expired QR code.')
    }

    const branch = await Branch.findOne({
        _id: table.branchId,
        status: 'active',
    }).lean()

    if (!branch) {
        throw new HttpError(404, 'Branch not found or inactive.')
    }

    const [admin, adminSetting, superSetting] = await Promise.all([
        Admin.findById(branch.adminId)
            .select('restaurant.name restaurant.category restaurantName businessType status')
            .lean(),
        AdminSetting.findOne({ adminId: branch.adminId })
            .select(
                'appearance.squareLogoUrl appearance.horizontalLogoUrl appearance.iconLogoUrl appearance.logoUrl appearance.faviconUrl appearance.customerLogo operations billing.gstEnabled',
            )
            .lean(),
        SuperSetting.getSettings(),
    ])

    if (!admin || admin.status === 'suspended') {
        throw new HttpError(404, 'Restaurant is currently unavailable.')
    }

    const faviconUrl = adminSetting?.appearance?.faviconUrl || ''

    let resolvedSplash = branch.splashScreen ?? {}
    if (!branch.isMainBranch && resolvedSplash.useMainBranchSplash) {
        const mainBranch = await Branch.findOne({
            adminId: branch.adminId,
            isMainBranch: true,
        })
            .select('splashScreen')
            .lean()
        if (mainBranch?.splashScreen) {
            resolvedSplash = mainBranch.splashScreen
        }
    }

    const { url: logoUrl, wide: logoWide } = resolveCustomerLogo(
        adminSetting?.appearance,
        resolvedSplash.logoUrl,
    )

    const [categories, items] = await Promise.all([
        MenuCategory.find({
            adminId: branch.adminId,
            branchId: branch._id,
            isActive: true,
        })
            .sort({ sortOrder: 1, name: 1 })
            .lean(),
        MenuItem.find({
            adminId: branch.adminId,
            branchId: branch._id,
        })
            .sort({ isFeatured: -1, createdAt: -1 })
            .lean(),
    ])

    const displayRestaurantName =
        branch.restaurantName?.trim() ||
        admin.restaurant?.name ||
        admin.restaurantName ||
        'Restaurant'

    response.json({
        restaurant: {
            name: displayRestaurantName,
            businessType: admin.restaurant?.category || admin.businessType || 'Restaurant',
            logoUrl,
            logoWide,
            faviconUrl,
        },
        platformFeatures: {
            deliveryEnabled: Boolean(superSetting?.general?.deliveryEnabled),
        },
        billingConfig: {
            taxRate:
                adminSetting?.billing?.gstEnabled === false
                    ? 0
                    : Number(adminSetting?.operations?.defaultTaxRate) || 0,
            taxInclusive:
                adminSetting?.billing?.gstEnabled !== false &&
                Boolean(adminSetting?.operations?.taxInclusivePricing),
            serviceChargePercent:
                Number(adminSetting?.operations?.serviceChargePercent) || 0,
            deliveryCharge: Number(adminSetting?.operations?.deliveryCharge) || 0,
            freeDeliveryThreshold:
                Number(adminSetting?.operations?.freeDeliveryThreshold) || 0,
        },
        branch: {
            id: String(branch._id),
            name: branch.name,
            isMainBranch: Boolean(branch.isMainBranch),
            contactNumber: branch.contactNumber || '',
            address: branch.address?.fullAddress || branch.address?.city || '',
            geofenceEnabled:
                table.orderType === 'dine_in' &&
                branch.geofence?.latitude != null &&
                branch.geofence?.longitude != null,
            geofenceRadiusMeters: branch.geofence?.radiusMeters ?? 100,
            customerTheme: {
                ...DEFAULT_THEME,
                ...(branch.customerTheme ?? {}),
            },
            orderSettings: (() => {
                const modes =
                    Array.isArray(branch.orderSettings?.paymentModes) &&
                    branch.orderSettings.paymentModes.length > 0
                        ? branch.orderSettings.paymentModes
                        : [branch.orderSettings?.paymentMode || 'pay_at_desk']
                return {
                    orderingEnabled: branch.orderSettings?.orderingEnabled !== false,
                    paymentMode: modes[0],
                    paymentModes: modes,
                    upiId: branch.orderSettings?.upiId || '',
                    upiMerchantName:
                        branch.orderSettings?.upiMerchantName ||
                        displayRestaurantName ||
                        branch.name,
                    merchantPhone: branch.orderSettings?.merchantPhone || '',
                }
            })(),
            splashScreen: {
                enabled: resolvedSplash.enabled !== false,
                header: resolvedSplash.header ?? 'Namaste & Welcome',
                heading: resolvedSplash.heading || displayRestaurantName || branch.name,
                logoUrl,
                logoWide,
                extraImageUrl: resolvedSplash.extraImageUrl || '',
                quote:
                    resolvedSplash.quote ??
                    'Good food is the foundation of genuine happiness.',
                description:
                    resolvedSplash.description ??
                    'Freshly prepared dishes crafted for your table.',
                footer:
                    resolvedSplash.footer ??
                    'Tap below or wait a moment to explore the menu',
                floatingIcon: resolvedSplash.floatingIcon ?? 'food',
                durationSeconds: resolvedSplash.durationSeconds ?? 3,
            },
        },
        table: {
            id: String(table._id),
            orderType: table.orderType,
            tableNumber: table.tableNumber,
            area: table.area,
            capacity: table.capacity,
            status: table.status,
        },
        categories: categories.map((c) => ({
            id: String(c._id),
            name: c.name,
            slug: c.slug,
            description: c.description || '',
            sortOrder: c.sortOrder ?? 0,
        })),
        items: items.map((it) => ({
            id: String(it._id),
            categoryId: it.categoryId ? String(it.categoryId) : null,
            category: it.category || '',
            name: it.name,
            description: it.description || '',
            imageUrl: it.imageUrl || '',
            foodType: it.foodType || 'veg',
            price: it.price ?? 0,
            prepTimeMinutes: it.prepTimeMinutes ?? 15,
            tags: it.tags ?? [],
            isFeatured: Boolean(it.isFeatured),
            isAvailable: it.isAvailable !== false,
            variants: it.variants ?? [],
            customizationGroups: it.customizationGroups ?? [],
            isCombo: Boolean(it.isCombo),
            comboItems: it.comboItems ?? [],
            discount: it.discount ?? { enabled: false },
        })),
    })
})

router.get('/platform-features', async (request, response) => {
    const superSetting = await SuperSetting.getSettings()
    response.json({
        deliveryEnabled: Boolean(superSetting?.general?.deliveryEnabled),
    })
})

export default router
