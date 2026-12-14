import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import {
    razorpayKeyId,
    razorpayKeySecret,
    razorpayPayeeName,
} from '../../../config/env.js'
import Branch from '../../../models/admin/branch.model.js'
import BranchManager from '../../../models/admin/branchManager.model.js'
import MenuItem from '../../../models/admin/menuItem.model.js'
import SubscriptionPayment from '../../../models/admin/subscriptionPayment.model.js'
import Plan from '../../../models/superAdmin/plans.model.js'
import SuperSetting from '../../../models/superAdmin/superSetting.model.js'
import { assertObjectId, HttpError } from '../../../utils/http.js'
import { updateAdminSettings } from '../settings/adminSettings.service.js'
import { generateStaffPin } from '../staff/staffPin.js'
import { assertPhoneUnused, normalizePhone } from '../staff/phoneMatch.js'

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
    let generatedPin = null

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
            idType === 'email' ? idValue.toLowerCase() : normalizePhone(idValue)
        if (idType === 'phone') {
            await assertPhoneUnused(normalizedValue, { ignoreManagerBranchId: branch._id })
        }

        const rawToken = crypto.randomBytes(24).toString('hex')
        const inviteTokenHash = crypto
            .createHash('sha256')
            .update(rawToken)
            .digest('hex')
        const inviteExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

        manager = await BranchManager.findOne({
            adminId: admin._id,
            branchId: branch._id,
        }).select('+pinHash')

        // Keep the PIN only when this is the same person saved again; otherwise issue a random PIN,
        // returned once so the owner can pass it on (only its hash is stored).
        const samePerson =
            manager?.pinHash &&
            (idType === 'email' ? manager.email : manager.phone) === normalizedValue
        let pinHash = manager?.pinHash
        if (!samePerson) {
            generatedPin = generateStaffPin()
            pinHash = await bcrypt.hash(generatedPin, 12)
        }
        if (manager) {
            manager.name = managerName
            manager.email = idType === 'email' ? normalizedValue : undefined
            manager.phone = idType === 'phone' ? normalizedValue : undefined
            manager.pinHash = pinHash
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
                pinHash,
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
        ...(generatedPin ? { generatedPin } : {}),
    }
}

export async function saveMenuStep(admin, body = {}) {
    const choice = body.choice
    if (!VALID_MENU_CHOICES.includes(choice)) {
        throw new HttpError(400, 'Invalid menu setup choice.')
    }
    // BUG-012: after onboarding the live menu is managed from the menu pages; this step would replace it.
    if (admin.onboarding?.isComplete) {
        throw new HttpError(409, 'Onboarding is already complete. Manage your menu from the Menu page.')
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

        // Re-sending this step replaces only the main branch's starter items, never other branches.
        await MenuItem.deleteMany({ adminId: admin._id, branchId: branch?._id ?? null })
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

    await updateAdminSettings(admin._id, { appearance: appearancePatch })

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

export async function getOnboardingPlans(admin) {
    const [plans, superSettings] = await Promise.all([
        Plan.find({ isActive: true })
            .sort({ 'pricing.monthly': 1 })
            .populate('features.feature', 'key name description category valueType unit')
            .lean(),
        SuperSetting.getSettings(),
    ])

    return {
        plans: plans.map((p) => ({
            id: String(p._id),
            name: p.name,
            slug: p.slug,
            description: p.description || '',
            pricing: {
                monthly: Number(p.pricing?.monthly) || 0,
                yearly: Number(p.pricing?.yearly) || 0,
                currency: p.pricing?.currency || 'INR',
            },
            features: (p.features ?? [])
                .filter((f) => f.enabled && f.feature?.name)
                .map((f) => ({
                    key: f.feature.key,
                    name: f.feature.name,
                    description: f.feature.description || '',
                    category: f.feature.category || '',
                    valueType: f.feature.valueType,
                    limit: f.limit ?? null,
                    unit: f.feature.unit || '',
                })),
        })),
        razorpay: {
            enabled: Boolean(razorpayKeyId && razorpayKeySecret),
            keyId: razorpayKeyId,
            payeeName: razorpayPayeeName,
        },
        defaultSubscription: {
            planName: admin.subscription?.planName || 'Default Trial Plan',
            trialDays: Number(superSettings?.subscription?.trialDays ?? 365),
        },
    }
}

export async function createOnboardingRazorpayOrder(admin, body = {}) {
    assertObjectId(body.planId, 'planId')
    const billingCycle = body.billingCycle === 'yearly' ? 'yearly' : 'monthly'

    const plan = await Plan.findOne({ _id: body.planId, isActive: true }).lean()
    if (!plan) throw new HttpError(404, 'Selected plan not found.')

    const price = Number(plan.pricing?.[billingCycle] ?? 0)
    const amountPaise = Math.max(0, Math.round(price * 100))

    if (amountPaise === 0) {
        return { freePlan: true, planId: String(plan._id), billingCycle }
    }

    if (!razorpayKeyId || !razorpayKeySecret) {
        throw new HttpError(
            503,
            'Razorpay is not configured on the server yet. You can skip payment to use the default free trial.',
        )
    }

    const authHeader = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64')
    const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            amount: amountPaise,
            currency: plan.pricing?.currency || 'INR',
            receipt: `onb_${String(admin._id).slice(-8)}_${Date.now().toString().slice(-6)}`,
            notes: {
                adminId: String(admin._id),
                planId: String(plan._id),
                billingCycle,
            },
        }),
    })

    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.id) {
        throw new HttpError(
            502,
            data?.error?.description || 'Failed to create Razorpay payment order.',
        )
    }

    return {
        freePlan: false,
        orderId: data.id,
        amount: data.amount,
        currency: data.currency || 'INR',
        keyId: razorpayKeyId,
        payeeName: razorpayPayeeName,
        planName: plan.name,
    }
}

export async function verifyOnboardingRazorpayPayment(admin, body = {}) {
    assertObjectId(body.planId, 'planId')
    const billingCycle = body.billingCycle === 'yearly' ? 'yearly' : 'monthly'

    const plan = await Plan.findOne({ _id: body.planId, isActive: true })
        .populate('features.feature')
        .lean()
    if (!plan) throw new HttpError(404, 'Selected plan not found.')

    const price = Number(plan.pricing?.[billingCycle] ?? 0)
    if (price > 0) {
        if (!razorpayKeySecret) {
            throw new HttpError(503, 'Razorpay is not configured.')
        }
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            throw new HttpError(400, 'Missing Razorpay payment verification details.')
        }
        const expectedSig = crypto
            .createHmac('sha256', razorpayKeySecret)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex')

        if (expectedSig !== razorpay_signature) {
            throw new HttpError(400, 'Payment signature verification failed.')
        }

        // The signature only proves this payment belongs to this order. Make sure the order
        // was created for this account, plan, billing cycle and price.
        const authHeader = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64')
        const orderRes = await fetch(
            `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`,
            { headers: { Authorization: `Basic ${authHeader}` } },
        )
        const rzOrder = await orderRes.json().catch(() => null)
        if (!orderRes.ok || !rzOrder?.id) {
            throw new HttpError(502, 'Could not confirm the payment with Razorpay. Please try again.')
        }
        const expectedAmount = Math.max(0, Math.round(price * 100))
        if (
            rzOrder.id !== razorpay_order_id ||
            Number(rzOrder.amount) !== expectedAmount ||
            (rzOrder.currency || 'INR') !== (plan.pricing?.currency || 'INR') ||
            String(rzOrder.notes?.adminId ?? '') !== String(admin._id) ||
            String(rzOrder.notes?.planId ?? '') !== String(plan._id) ||
            String(rzOrder.notes?.billingCycle ?? '') !== billingCycle
        ) {
            throw new HttpError(400, 'This payment does not match the selected plan.')
        }

        // Each payment can activate a plan only once (unique index on paymentId).
        try {
            await SubscriptionPayment.create({
                paymentId: razorpay_payment_id,
                orderId: razorpay_order_id,
                adminId: admin._id,
                planId: plan._id,
                billingCycle,
                amount: expectedAmount,
                currency: rzOrder.currency || 'INR',
            })
        } catch (error) {
            if (error?.code === 11000) {
                throw new HttpError(400, 'This payment has already been used.')
            }
            throw error
        }
    }

    const now = new Date()
    const days = billingCycle === 'yearly' ? 365 : 30
    const endsAt = new Date(now.getTime() + days * 86400000)

    admin.subscription = {
        planId: plan._id,
        planName: plan.name,
        planSlug: plan.slug,
        billingCycle: price === 0 ? 'free' : billingCycle,
        status: 'active',
        trialEndsAt: null,
        currentPeriodStart: now,
        currentPeriodEnd: endsAt,
        features: (plan.features ?? [])
            .filter((item) => item.feature?.key)
            .map((item) => ({
                featureId: item.feature._id,
                key: item.feature.key,
                name: item.feature.name ?? '',
                valueType: item.feature.valueType ?? 'boolean',
                enabled: Boolean(item.enabled),
                limit: item.limit ?? null,
            })),
    }

    if (!admin.onboarding) admin.onboarding = {}
    admin.onboarding.isComplete = true
    admin.onboarding.currentStep = 'completed'
    admin.onboarding.completedAt = now
    await admin.save()

    return { user: admin.toPublic() }
}
