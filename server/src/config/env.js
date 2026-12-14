import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { isValidEncryptionKey } from '../utils/secretBox.js'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(currentDirectory, '../../.env') })

const port = Number(process.env.PORT || 3000)
const mongoUri = process.env.MONGODB_URI
const superAdminSignupPin = process.env.SUPER_ADMIN_SIGNUP_PIN
const jwtSecret = process.env.JWT_SECRET
const googleClientId = process.env.GOOGLE_CLIENT_ID || ''
const googleAllowedClientIds = [
  googleClientId,
  ...(process.env.GOOGLE_ALLOWED_CLIENT_IDS || '')
    .split(',')
    .map((id) => id.trim()),
].filter(Boolean)
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET || ''
const googleRedirectUri =
  process.env.GOOGLE_REDIRECT_URI ||
  `http://localhost:${port}/api/v1/admin/auth/google/callback`
const googleMobileRedirectUri =
  process.env.GOOGLE_MOBILE_REDIRECT_URI ||
  'https://server.eatwana.in/api/auth/google/callback'
const adminClientUrl = process.env.ADMIN_CLIENT_URL || 'http://localhost:5174'
const razorpayKeyId = process.env.RAZORPAY_KEY_ID || ''
const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET || ''
const razorpayPayeeName = process.env.RAZORPAY_PAYEE_NAME || 'Restaurant SaaS Platform'
const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535')
}

if (!mongoUri) {
  throw new Error('MONGODB_URI must be set in server/.env')
}

// BUG-014: secrets stored in the database (the SMTP password) are encrypted with this key.
if (!isValidEncryptionKey(process.env.SETTINGS_ENCRYPTION_KEY)) {
  throw new Error(
    'SETTINGS_ENCRYPTION_KEY must be set in server/.env to 64 hex characters (generate one with: openssl rand -hex 32)',
  )
}

export {
  port,
  mongoUri,
  corsOrigins,
  superAdminSignupPin,
  jwtSecret,
  googleClientId,
  googleAllowedClientIds,
  googleClientSecret,
  googleRedirectUri,
  googleMobileRedirectUri,
  adminClientUrl,
  razorpayKeyId,
  razorpayKeySecret,
  razorpayPayeeName,
}
