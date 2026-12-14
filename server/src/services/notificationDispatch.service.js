import nodemailer from 'nodemailer'
import Admin from '../models/admin/admin.model.js'
import AdminSetting from '../models/admin/adminSetting.model.js'
import SuperSetting from '../models/superAdmin/superSetting.model.js'
import { decryptSecret } from '../utils/secretBox.js'

export function renderUniversalTemplate(template = '', vars = {}) {
    return String(template).replace(/\{\{(\w+)\}\}/g, (_, key) =>
        vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : '',
    )
}

export function isOrderEventEnabled(adminSettings, eventType) {
    const events = adminSettings?.notifications?.events ?? {}
    if (eventType === 'order_created') return events.newOrder !== false
    if (eventType === 'order_cancelled') return events.orderCancelled !== false
    return true
}

export async function sendSmtpEmail({ to, subject, text, html, superSettings }) {
    const smtp = superSettings?.notifications?.smtp ?? {}
    const host = smtp.host || process.env.SMTP_HOST || ''
    const port = Number(smtp.port || process.env.SMTP_PORT) || 587
    let secure =
        smtp.host
            ? Boolean(smtp.secure)
            : String(process.env.SMTP_SECURE || '').toLowerCase() === 'true'
    if (port === 587 && secure) {
        // Port 587 uses STARTTLS, not implicit SSL
        secure = false
    }
    const fromEmail =
        superSettings?.notifications?.fromEmail ||
        process.env.SMTP_FROM_EMAIL ||
        smtp.user ||
        process.env.SMTP_USER ||
        'noreply@localhost'
    // BUG-014: the saved password is encrypted. SMTP_PASS is used only when none is saved, never after a
    // failed decryption (that would silently send with different credentials).
    let pass = process.env.SMTP_PASS || ''
    if (smtp.pass) {
        try {
            pass = decryptSecret(smtp.pass)
        } catch {
            console.error('[SMTP] The saved SMTP password could not be decrypted. Check SETTINGS_ENCRYPTION_KEY, or save the password again.')
            throw new Error('The saved SMTP password could not be decrypted.')
        }
    }
    const user = smtp.user || process.env.SMTP_USER || (pass ? fromEmail : '')

    if (!host || !to) return false

    const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user
            ? {
                  auth: {
                      user,
                      pass,
                  },
              }
            : {}),
    })

    const fromName =
        superSettings?.notifications?.fromName ||
        process.env.SMTP_FROM_NAME ||
        'Restaurant SaaS'

    await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to,
        ...(superSettings?.notifications?.replyToEmail
            ? { replyTo: superSettings.notifications.replyToEmail }
            : {}),
        subject,
        text,
        ...(html ? { html } : {}),
    })
    return true
}

/**
 * Platform-only SMTP sender reserved for mandatory Admin/Staff auth emails:
 * signup OTP, login email verification, password reset, and staff PIN reset.
 */
export async function sendAuthOtpEmail({ to, subject, text, html }) {
    const superSetting = await SuperSetting.getSettings()
    return sendSmtpEmail({
        to,
        subject,
        text,
        html,
        superSettings: superSetting,
    })
}

function normalizePhone(phone) {
    return String(phone ?? '').replace(/\D/g, '')
}

export async function sendWhatsAppAlert({
    to,
    templateName,
    languageCode = 'en',
    bodyText,
    whatsappConfig,
}) {
    const phoneNumberId = String(whatsappConfig?.phoneNumberId ?? '').trim()
    const accessToken = String(whatsappConfig?.accessToken ?? '').trim()
    const recipient = normalizePhone(to)

    if (!phoneNumberId || !accessToken || !recipient) return false

    const endpoint = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`
    const payload = templateName
        ? {
              messaging_product: 'whatsapp',
              to: recipient,
              type: 'template',
              template: {
                  name: templateName,
                  language: { code: languageCode || 'en' },
              },
          }
        : {
              messaging_product: 'whatsapp',
              to: recipient,
              type: 'text',
              text: { body: bodyText || '' },
          }

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
    })
    return res.ok
}

export async function dispatchExternalOrderAlerts({
    adminId,
    branch,
    eventType,
    title,
    message,
    orderData = null,
}) {
    try {
        const [admin, adminSetting, superSetting] = await Promise.all([
            Admin.findById(adminId).select('email restaurant.name restaurantName name').lean(),
            AdminSetting.findOne({ adminId }).lean(),
            SuperSetting.getSettings(),
        ])

        if (!isOrderEventEnabled(adminSetting, eventType)) return

        const platformChannels = superSetting?.notifications?.channels ?? {}
        const adminNotif = adminSetting?.notifications ?? {}

        // Platform SMTP is reserved strictly for Admin OTP, email verification, and password/PIN reset.
        // WhatsApp channel (Super Admin template + platform toggle + admin credentials & toggle)
        const whatsappAllowed =
            platformChannels.whatsappEnabled !== false && adminNotif.whatsappEnabled === true
        if (whatsappAllowed) {
            const tpl = superSetting?.notifications?.whatsappTemplate ?? {}
            const vars = {
                customerName: orderData?.customerName || 'Guest',
                orderNumber: orderData?.orderNumber || '',
                restaurantName:
                    branch?.restaurantName?.trim() ||
                    admin?.restaurant?.name ||
                    admin?.restaurantName ||
                    branch?.name ||
                    'Restaurant',
                status: eventType === 'order_cancelled' ? 'cancelled' : 'received',
                total: orderData?.total ?? '',
            }
            const renderedBody = renderUniversalTemplate(tpl.bodyTemplate, vars) || message

            // Alert admin's configured WhatsApp phone
            if (adminNotif.whatsapp?.recipientPhone) {
                await sendWhatsAppAlert({
                    to: adminNotif.whatsapp.recipientPhone,
                    templateName: tpl.orderAlertTemplateName,
                    languageCode: tpl.languageCode || 'en',
                    bodyText: renderedBody,
                    whatsappConfig: adminNotif.whatsapp,
                }).catch(() => {})
            }

            // Alert customer if enabled by admin
            if (adminNotif.customerAlertsEnabled !== false && orderData?.customerPhone) {
                await sendWhatsAppAlert({
                    to: orderData.customerPhone,
                    templateName: tpl.customerAlertTemplateName,
                    languageCode: tpl.languageCode || 'en',
                    bodyText: renderedBody,
                    whatsappConfig: adminNotif.whatsapp,
                }).catch(() => {})
            }
        }
    } catch {
        // Never block order flow on external notification errors
    }
}
