import Branch from '../../models/admin/branch.model.js'
import SuperNotification from '../../models/superAdmin/superNotification.model.js'
import SuperSetting from '../../models/superAdmin/superSetting.model.js'
import SupportThread from '../../models/support/supportThread.model.js'
import { assertObjectId, HttpError } from '../../utils/http.js'
import { emitSupportReplyNotification } from '../admin/notifications/adminNotifications.service.js'

const GEMINI_MODEL = process.env.GEMINI_SUPPORT_MODEL || 'gemini-2.5-flash'
const HUMAN_IDLE_MS = 2 * 60 * 1000 // If super admin hasn't replied in 2 minutes, AI can assist

function toClientThread(thread) {
    if (!thread) return null
    const messages = Array.isArray(thread.messages)
        ? thread.messages.map((m) => ({
              id: String(m._id),
              senderType: m.senderType,
              senderName: m.senderName || '',
              text: m.text,
              readByAdmin: Boolean(m.readByAdmin),
              readBySuperAdmin: Boolean(m.readBySuperAdmin),
              readAt: m.readAt || null,
              createdAt: m.createdAt,
          }))
        : []
    return {
        id: String(thread._id),
        adminId: String(thread.adminId),
        restaurantName: thread.restaurantName || '',
        adminName: thread.adminName || '',
        adminEmail: thread.adminEmail || '',
        adminPhone: thread.adminPhone || '',
        status: thread.status || 'open',
        unreadByAdmin: thread.unreadByAdmin || 0,
        unreadBySuperAdmin: thread.unreadBySuperAdmin || 0,
        lastMessageText: thread.lastMessageText || '',
        lastMessageAt: thread.lastMessageAt || thread.updatedAt,
        lastSender: thread.lastSender || '',
        collectedQuerySummary: thread.collectedQuerySummary || '',
        messages,
    }
}

export async function getSupportContactInfo() {
    const settings = await SuperSetting.getSettings()
    const g = settings?.general ?? {}
    return {
        platformName: g.platformName || 'Platform Support',
        supportEmail: g.supportEmail || '',
        supportPhone: g.supportPhone || '',
        supportWhatsapp: g.supportWhatsapp || g.supportPhone || '',
        supportAvailable: g.supportAvailable !== false,
        supportAiAutoReply: g.supportAiAutoReply !== false,
    }
}

async function generateAiSupportReply({ thread, userMessage, contact }) {
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    const recentHistory = (thread.messages || [])
        .slice(-10)
        .map((m) => {
            const who =
                m.senderType === 'admin'
                    ? `${thread.adminName || 'Restaurant Admin'}`
                    : m.senderType === 'ai'
                      ? 'Support Assistant (AI)'
                      : 'Super Admin'
            return `${who}: ${m.text}`
        })
        .join('\n')

    const whatsappHint = contact.supportWhatsapp
        ? `For urgent/instant assistance, they can also message on WhatsApp (${contact.supportWhatsapp}).`
        : ''

    if (apiKey) {
        try {
            const prompt = [
                `You are the polite, helpful Customer Support Assistant acting on behalf of the Super Admin for "${contact.platformName}".`,
                `Currently the Super Admin is away or busy, so you are chatting with the restaurant admin/manager ("${thread.adminName}" from "${thread.restaurantName || 'their restaurant'}") to help them and collect full details of their query.`,
                `Guidelines:`,
                `- Be warm, concise (2-4 short sentences), and conversational like WhatsApp support.`,
                `- Acknowledge their message and answer general platform questions (orders, menu, staff PINs, QR tables, coupons, payments, settings) if helpful.`,
                `- Ask 1-2 clear follow-up questions if details are missing (e.g., which branch, order number, staff role, or exact error message) so the Super Admin has complete context.`,
                `- Mention that the Super Admin will review and reply soon${whatsappHint ? `, and ${whatsappHint}` : '.'}`,
                `\nRecent conversation:\n${recentHistory}\n\nLatest message from admin: ${userMessage}\n\nReply directly as the Support Assistant (no markdown headers):`,
            ].join('\n')

            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ role: 'user', parts: [{ text: prompt }] }],
                        generationConfig: {
                            temperature: 0.6,
                            maxOutputTokens: 260,
                        },
                    }),
                },
            )
            if (res.ok) {
                const data = await res.json().catch(() => null)
                const reply = data?.candidates?.[0]?.content?.parts
                    ?.map((p) => p.text || '')
                    .join('')
                    .trim()
                if (reply) return reply
            }
        } catch {
            // Fall through to deterministic fallback
        }
    }

    const msgCount = (thread.messages || []).filter((m) => m.senderType === 'admin').length
    if (msgCount <= 1) {
        return `Hi ${thread.adminName || 'there'}! I'm the Support Assistant stepping in while our Super Admin is away. Could you please share a few more details about your query (such as the branch name, feature, or any error message you see) so I can log it for a faster resolution?${contact.supportWhatsapp ? ` For instant help, you can also reach us on WhatsApp.` : ''}`
    }
    return `Thanks for sharing those details! I've noted your query for our Super Admin, who will review this chat and reply shortly.${contact.supportWhatsapp ? ` If it's urgent, please tap the WhatsApp button above for instant support.` : ''}`
}

async function getOrCreateThreadForAdmin(admin) {
    let thread = await SupportThread.findOne({ adminId: admin._id })
    const restaurantName =
        admin?.restaurant?.name || admin?.restaurantName || admin?.name || 'Restaurant'
    if (!thread) {
        thread = await SupportThread.create({
            adminId: admin._id,
            restaurantName,
            adminName: admin?.name || 'Admin',
            adminEmail: admin?.email || '',
            adminPhone: admin?.phone || '',
            status: 'open',
        })
    } else if (
        thread.restaurantName !== restaurantName ||
        thread.adminName !== (admin?.name || thread.adminName)
    ) {
        thread.restaurantName = restaurantName
        if (admin?.name) thread.adminName = admin.name
        if (admin?.email) thread.adminEmail = admin.email
        if (admin?.phone) thread.adminPhone = admin.phone
        await thread.save()
    }
    return thread
}

export async function getAdminSupportThread(admin) {
    const [thread, contact] = await Promise.all([
        getOrCreateThreadForAdmin(admin),
        getSupportContactInfo(),
    ])

    let changed = false
    const now = new Date()
    for (const m of thread.messages) {
        if (m.senderType !== 'admin' && !m.readByAdmin) {
            m.readByAdmin = true
            m.readAt = m.readAt || now
            changed = true
        }
    }
    if (thread.unreadByAdmin > 0) {
        thread.unreadByAdmin = 0
        changed = true
    }
    if (changed) await thread.save()

    return { thread: toClientThread(thread), contact }
}

export async function sendAdminSupportMessage(admin, { text, senderName } = {}) {
    const cleanText = typeof text === 'string' ? text.trim() : ''
    if (!cleanText) {
        throw new HttpError(400, 'Message cannot be empty.')
    }
    if (cleanText.length > 4000) {
        throw new HttpError(400, 'Message must be 4000 characters or fewer.')
    }

    const [thread, contact] = await Promise.all([
        getOrCreateThreadForAdmin(admin),
        getSupportContactInfo(),
    ])

    const now = new Date()
    const displayName =
        (typeof senderName === 'string' && senderName.trim()) ||
        admin?.name ||
        'Restaurant Admin'

    thread.messages.push({
        senderType: 'admin',
        senderName: displayName,
        text: cleanText,
        readByAdmin: true,
        readBySuperAdmin: false,
    })
    thread.status = 'open'
    thread.unreadBySuperAdmin = (thread.unreadBySuperAdmin || 0) + 1
    thread.lastMessageText = cleanText.slice(0, 200)
    thread.lastMessageAt = now
    thread.lastSender = 'admin'
    thread.collectedQuerySummary = cleanText.slice(0, 240)

    await thread.save()

    await SuperNotification.create({
        type: 'support_message',
        threadId: thread._id,
        adminId: admin._id,
        title: `Support message from ${thread.restaurantName || displayName}`,
        description: cleanText.slice(0, 200),
        read: false,
    }).catch(() => {})

    // Determine whether AI should respond on behalf of Super Admin
    const lastHumanReply = [...thread.messages]
        .reverse()
        .find((m) => m.senderType === 'super_admin')
    const superAdminRecentlyActive =
        lastHumanReply &&
        Date.now() - new Date(lastHumanReply.createdAt).getTime() < HUMAN_IDLE_MS

    const shouldAiReply =
        contact.supportAiAutoReply &&
        (!contact.supportAvailable || !superAdminRecentlyActive)

    if (shouldAiReply) {
        const aiReplyText = await generateAiSupportReply({
            thread,
            userMessage: cleanText,
            contact,
        })
        if (aiReplyText) {
            const aiTime = new Date()
            thread.messages.push({
                senderType: 'ai',
                senderName: 'Support Assistant (AI)',
                text: aiReplyText,
                readByAdmin: true,
                readBySuperAdmin: false,
            })
            thread.lastMessageText = aiReplyText.slice(0, 200)
            thread.lastMessageAt = aiTime
            thread.lastSender = 'ai'
            await thread.save()
        }
    }

    return { thread: toClientThread(thread), contact }
}

export async function markAdminSupportRead(admin) {
    const thread = await SupportThread.findOne({ adminId: admin._id })
    if (!thread) return { ok: true }
    const now = new Date()
    let changed = false
    for (const m of thread.messages) {
        if (m.senderType !== 'admin' && !m.readByAdmin) {
            m.readByAdmin = true
            m.readAt = m.readAt || now
            changed = true
        }
    }
    if (thread.unreadByAdmin > 0) {
        thread.unreadByAdmin = 0
        changed = true
    }
    if (changed) await thread.save()
    return { ok: true }
}

/* -------------------------------------------------------------------
   Super Admin Support Inbox
-------------------------------------------------------------------- */

export async function listSuperSupportThreads({ search = '', status = 'all' } = {}) {
    const filter = {}
    if (status === 'open' || status === 'resolved') {
        filter.status = status
    }
    if (typeof search === 'string' && search.trim()) {
        const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        filter.$or = [
            { restaurantName: rx },
            { adminName: rx },
            { adminEmail: rx },
            { adminPhone: rx },
            { lastMessageText: rx },
        ]
    }
    const threads = await SupportThread.find(filter)
        .sort({ lastMessageAt: -1 })
        .lean()

    const items = threads.map((t) => ({
        id: String(t._id),
        adminId: String(t.adminId),
        restaurantName: t.restaurantName || '',
        adminName: t.adminName || '',
        adminEmail: t.adminEmail || '',
        adminPhone: t.adminPhone || '',
        status: t.status || 'open',
        unreadBySuperAdmin: t.unreadBySuperAdmin || 0,
        lastMessageText: t.lastMessageText || '',
        lastMessageAt: t.lastMessageAt || t.updatedAt,
        lastSender: t.lastSender || '',
        collectedQuerySummary: t.collectedQuerySummary || '',
        messageCount: Array.isArray(t.messages) ? t.messages.length : 0,
    }))

    const totalUnread = items.reduce((sum, item) => sum + (item.unreadBySuperAdmin || 0), 0)
    return { threads: items, totalUnread }
}

export async function getSuperSupportThread(threadId) {
    assertObjectId(threadId, 'threadId')
    const thread = await SupportThread.findById(threadId)
    if (!thread) throw new HttpError(404, 'Support conversation not found.')

    const now = new Date()
    let changed = false
    for (const m of thread.messages) {
        if (!m.readBySuperAdmin) {
            m.readBySuperAdmin = true
            if (m.senderType === 'admin' && !m.readAt) m.readAt = now
            changed = true
        }
    }
    if (thread.unreadBySuperAdmin > 0) {
        thread.unreadBySuperAdmin = 0
        changed = true
    }
    if (changed) await thread.save()

    return toClientThread(thread)
}

export async function sendSuperSupportMessage(superAdmin, threadId, { text } = {}) {
    assertObjectId(threadId, 'threadId')
    const cleanText = typeof text === 'string' ? text.trim() : ''
    if (!cleanText) {
        throw new HttpError(400, 'Reply message cannot be empty.')
    }
    if (cleanText.length > 4000) {
        throw new HttpError(400, 'Message must be 4000 characters or fewer.')
    }

    const thread = await SupportThread.findById(threadId)
    if (!thread) throw new HttpError(404, 'Support conversation not found.')

    const now = new Date()
    for (const m of thread.messages) {
        if (!m.readBySuperAdmin) {
            m.readBySuperAdmin = true
            if (m.senderType === 'admin' && !m.readAt) m.readAt = now
        }
    }

    thread.messages.push({
        senderType: 'super_admin',
        senderName: superAdmin?.name || 'Super Admin',
        text: cleanText,
        readByAdmin: false,
        readBySuperAdmin: true,
    })
    thread.status = 'open'
    thread.unreadBySuperAdmin = 0
    thread.unreadByAdmin = (thread.unreadByAdmin || 0) + 1
    thread.lastMessageText = cleanText.slice(0, 200)
    thread.lastMessageAt = now
    thread.lastSender = 'super_admin'

    await thread.save()

    // Notify restaurant admin (Web Bell + Web Push + Mobile Push)
    const branch =
        (await Branch.findOne({ adminId: thread.adminId, isMainBranch: true }).lean()) ||
        (await Branch.findOne({ adminId: thread.adminId }).lean())

    if (branch) {
        await emitSupportReplyNotification({
            adminId: thread.adminId,
            branch,
            title: 'Support Reply from Super Admin',
            message: cleanText.slice(0, 180),
        }).catch(() => {})
    }

    return toClientThread(thread)
}

export async function updateSuperSupportThreadStatus(threadId, status) {
    assertObjectId(threadId, 'threadId')
    if (!['open', 'resolved'].includes(status)) {
        throw new HttpError(400, 'Status must be "open" or "resolved".')
    }
    const thread = await SupportThread.findByIdAndUpdate(
        threadId,
        { $set: { status } },
        { returnDocument: 'after' },
    )
    if (!thread) throw new HttpError(404, 'Support conversation not found.')
    return toClientThread(thread)
}

export async function listSuperNotifications() {
    const docs = await SuperNotification.find({})
        .sort({ createdAt: -1 })
        .limit(35)
        .lean()
    const notifications = docs.map((n) => ({
        id: String(n._id),
        type: n.type,
        threadId: n.threadId ? String(n.threadId) : null,
        adminId: n.adminId ? String(n.adminId) : null,
        title: n.title,
        description: n.description,
        read: Boolean(n.read),
        createdAt: n.createdAt,
    }))
    const unreadCount = notifications.filter((n) => !n.read).length
    return { notifications, unreadCount }
}

export async function markSuperNotificationRead(id) {
    assertObjectId(id, 'notificationId')
    await SuperNotification.updateOne({ _id: id }, { $set: { read: true } })
    return { ok: true }
}

export async function markAllSuperNotificationsRead() {
    await SuperNotification.updateMany({ read: false }, { $set: { read: true } })
    return { ok: true }
}
