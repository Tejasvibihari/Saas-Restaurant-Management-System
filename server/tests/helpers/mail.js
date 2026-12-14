/** Emails "sent" by the app during a test (nodemailer is mocked in tests/setup/env.js). */
export const mailOutbox = []

/** Pulls the first 6-digit code out of the most recent email sent to `to`. */
export function lastOtpFor(to) {
    const msg = [...mailOutbox].reverse().find((m) => String(m.to).toLowerCase() === String(to).toLowerCase())
    if (!msg) throw new Error(`No email was sent to ${to}`)
    const match = /\b(\d{6})\b/.exec(`${msg.text ?? ''} ${msg.html ?? ''}`)
    if (!match) throw new Error(`No 6-digit code in the email to ${to}`)
    return match[1]
}
