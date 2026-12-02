import crypto from 'node:crypto'
import AdminSetting from '../../../models/admin/adminSetting.model.js'
import Branch from '../../../models/admin/branch.model.js'
import BranchManager from '../../../models/admin/branchManager.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import { HttpError } from '../../../utils/http.js'

const VALID_CATEGORIES = ['restaurant', 'cafe', 'bakery', 'cloud_kitchen']
const VALID_MENU_CHOICES = ['manual_items', 'categories_and_items', 'skipped']
const VALID_CUISINE_THEMES = [
    'north_indian',
    'south_indian',
    'chinese',
    'italian',
    'multi_cuisine',
    'custom',
]
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

function requireTrimmedString(value, label, max = 120) {
    if (typeof value !== 'string' || !value.trim()) {
        throw new HttpError(400, `${label} is required.`)
    }
    const trimmed = value.trim()
    if (trimmed.length > max) {
        throw new HttpError(400, `${label} must be ${max} characters or fewer.`)
    }
    return trimmed
}

async function getMainBranch(adminId) {
    return Branch.findOne({ adminId }).sort({ isMainBranch: -1, createdAt: 1 })
}

export async function getOnboardingState(admin) {
    const branch = await getMainBranch(admin._id)
    let manager = null
    if (branch?.managerType === 'assigned' && branch.managerId) {
        manager = await BranchManager.findById(branch.managerId)
    }

    return {
        user: admin.toPublic(),
        branch: branch ?? null,
        manager: manager ? manager.toPublic() : null,
    }
}

export async function saveRestaurantStep(admin, body = {}) {
    const name = requireTrimmedString(body.name, 'Restaurant name', 120)
    const category =
        typeof body.category === 'string' && VALID_CATEGORIES.includes(body.category)
            ? body.category
            : 'restaurant'
    const cuisine =
        typeof body.cuisine === 'string' ? body.cuisine.trim().slice(0, 80) : ''
    const country = requireTrimmedString(body.country, 'Country', 80)
    const city = requireTrimmedString(body.city, 'City', 80)

    admin.restaurant = {
        ...admin.restaurant?.toObject?.(),
        name,
        category,
        cuisine,
        country,
        city,
    }

    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.currentStep = 'branch'
    await admin.save()

    return { user: admin.toPublic() }
}

export async function saveBranchStep(admin, body = {}) {
    const name = requireTrimmedString(body.name || 'Main Branch', 'Branch name', 120)
    const contactNumber = requireTrimmedString(
        body.contactNumber,
        'Contact number',
        20,
    )

    const rawAddress = body.address
    let address
    if (typeof rawAddress === 'string') {
        address = {
            fullAddress: requireTrimmedString(rawAddress, 'Address', 400),
            city: admin.restaurant?.city ?? '',
            country: admin.restaurant?.country ?? '',
        }
    } else if (rawAddress && typeof rawAddress === 'object') {
        const fullAddress = requireTrimmedString(
            rawAddress.fullAddress ?? rawAddress.line1 ?? '',
            'Address',
            400,
        )
        address = {
            line1: String(rawAddress.line1 ?? '').trim().slice(0, 200),
            line2: String(rawAddress.line2 ?? '').trim().slice(0, 200),
            city: String(rawAddress.city ?? admin.restaurant?.city ?? '')
                .trim()
                .slice(0, 80),
            state: String(rawAddress.state ?? '').trim().slice(0, 80),
            country: String(rawAddress.country ?? admin.restaurant?.country ?? '')
                .trim()
                .slice(0, 80),
            postalCode: String(rawAddress.postalCode ?? '').trim().slice(0, 20),
            fullAddress,
        }
    } else {
        throw new HttpError(400, 'Branch address is required.')
    }

    let branch = await getMainBranch(admin._id)
    if (branch) {
        branch.name = name
        branch.address = address
        branch.contactNumber = contactNumber
        branch.isMainBranch = true
        await branch.save()
    } else {
        branch = await Branch.create({
            adminId: admin._id,
            name,
            isMainBranch: true,
            address,
            contactNumber,
            managerType: 'owner',
        })
    }

    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.currentStep = 'manager'
    await admin.save()

    return { user: admin.toPublic(), branch }
}

export async function saveManagerStep(admin, body = {}) {
    const branch = await getMainBranch(admin._id)
    if (!branch) {
        throw new HttpError(400, 'Create your first branch before assigning a manager.')
    }

    const { managerType } = body
    if (!['owner', 'assigned'].includes(managerType)) {
        throw new HttpError(400, 'managerType must be "owner" or "assigned".')
    }

    let manager = null

    if (managerType === 'owner') {
        branch.managerType = 'owner'
        branch.managerId = null
        await branch.save()

        await BranchManager.updateMany(
            { adminId: admin._id, branchId: branch._id, inviteStatus: 'pending' },
            { $set: { inviteStatus: 'revoked' } },
        )
    } else {
        const input = body.manager ?? {}
        const managerName = requireTrimmedString(input.name, 'Manager name', 100)
        const identifier = input.identifier ?? {}
        const idType = identifier.type
        const idValue =
            typeof identifier.value === 'string' ? identifier.value.trim() : ''

        if (!['email', 'phone'].includes(idType) || !idValue) {
            throw new HttpError(
                400,
                'Manager email or mobile number is required.',
            )
        }

        const normalizedValue =
            idType === 'email' ? idValue.toLowerCase() : idValue.replace(/\s+/g, '')

        const rawToken = crypto.randomBytes(24).toString('hex')
        const inviteTokenHash = crypto
            .createHash('sha256')
            .update(rawToken)
            .digest('hex')
        const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

        manager = await BranchManager.findOne({
            adminId: admin._id,
            branchId: branch._id,
        })

        if (manager) {
            manager.name = managerName
            manager.email = idType === 'email' ? normalizedValue : undefined
            manager.phone = idType === 'phone' ? normalizedValue : undefined
            manager.inviteStatus = 'pending'
            manager.inviteTokenHash = inviteTokenHash
            manager.inviteExpiresAt = inviteExpiresAt
            manager.status = 'invited'
            await manager.save()
        } else {
            manager = await BranchManager.create({
                adminId: admin._id,
                branchId: branch._id,
                name: managerName,
                [idType]: normalizedValue,
                inviteStatus: 'pending',
                inviteTokenHash,
                inviteExpiresAt,
                status: 'invited',
            })
        }

        branch.managerType = 'assigned'
        branch.managerId = manager._id
        await branch.save()
    }

    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.currentStep = 'menu'
    await admin.save()

    return {
        user: admin.toPublic(),
        branch,
        manager: manager ? manager.toPublic() : null,
    }
}

export async function saveMenuStep(admin, body = {}) {
    const choice = body.choice
    if (!VALID_MENU_CHOICES.includes(choice)) {
        throw new HttpError(400, 'Invalid menu setup choice.')
    }

    const branch = await getMainBranch(admin._id)

    if (choice !== 'skipped' && Array.isArray(body.items)) {
        const docs = []
        for (const item of body.items) {
            if (!item || typeof item !== 'object') continue
            const name = typeof item.name === 'string' ? item.name.trim() : ''
            const price = Number(item.price)
            if (!name || Number.isNaN(price) || price < 0) continue
            docs.push({
                adminId: admin._id,
                branchId: branch?._id ?? null,
                name: name.slice(0, 120),
                price,
                category:
                    typeof item.category === 'string' && item.category.trim()
                        ? item.category.trim().slice(0, 80)
                        : null,
            })
        }

        await MenuItem.deleteMany({ adminId: admin._id })
        if (docs.length > 0) {
            await MenuItem.insertMany(docs)
        }
    }

    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.menuSetupChoice = choice
    admin.onboarding.currentStep = 'theme'
    await admin.save()

    return { user: admin.toPublic() }
}

export async function saveThemeStep(admin, body = {}) {
    const cuisineTheme = body.cuisineTheme ?? 'custom'
    if (!VALID_CUISINE_THEMES.includes(cuisineTheme)) {
        throw new HttpError(400, 'Invalid cuisine theme.')
    }

    const appearancePatch = { cuisineTheme }
    if (body.primaryColor !== undefined) {
        if (
            typeof body.primaryColor !== 'string' ||
            !HEX_COLOR.test(body.primaryColor.trim())
        ) {
            throw new HttpError(400, 'primaryColor must be a valid hex color.')
        }
        appearancePatch.primaryColor = body.primaryColor.trim()
    }

    await AdminSetting.updateForAdmin(admin._id, { appearance: appearancePatch })

    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.currentStep = 'completed'
    await admin.save()

    return { user: admin.toPublic() }
}

export async function completeOnboarding(admin) {
    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.isComplete = true
    admin.onboarding.currentStep = 'completed'
    admin.onboarding.completedAt = new Date()
    await admin.save()

    return { user: admin.toPublic() }
}
