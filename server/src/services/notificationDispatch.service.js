import nodemailer from 'nodemailer'
import Admin from '../models/admin/admin.model.js'
import AdminSetting from '../models/admin/adminSetting.model.js'
import SuperSetting from '../models/superAdmin/superSetting.model.js'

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

export async function sendSmtpEmail({ to, subject, text, superSettings }) {
    const smtp = superSettings?.notifications?.smtp ?? {}
    if (!smtp.host || !to) return false

    const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: Number(smtp.port) || 587,
        secure: Boolean(smtp.secure),
        ...(smtp.user
            ? {
                  auth: {
                      user: smtp.user,
                      pass: smtp.pass || '',
                  },
              }
            : {}),
    })

    const fromName = superSettings?.notifications?.fromName || 'Restaurant SaaS'
    const fromEmail = superSettings?.notifications?.fromEmail || smtp.user || 'noreply@localhost'

    await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to,
        ...(superSettings?.notifications?.replyToEmail
            ? { replyTo: superSettings.notifications.replyToEmail }
            : {}),
        subject,
        text,
    })
    return true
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

        // 1. Email channel (Super Admin SMTP + platform toggle + admin toggle)
        const emailAllowed =
            platformChannels.emailEnabled !== false && adminNotif.emailEnabled !== false
        if (emailAllowed && admin?.email) {
            await sendSmtpEmail({
                to: admin.email,
                subject: title,
                text: `${title}\n\n${message}`,
                superSettings: superSetting,
            }).catch(() => {})
        }

        // 2. WhatsApp channel (Super Admin template + platform toggle + admin credentials & toggle)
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
