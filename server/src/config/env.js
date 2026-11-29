import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const currentDirectory = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(currentDirectory, '../../.env') })

const port = Number(process.env.PORT || 3000)
const mongoUri = process.env.MONGODB_URI
const superAdminSignupPin = process.env.SUPER_ADMIN_SIGNUP_PIN
const jwtSecret = process.env.JWT_SECRET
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

export { port, mongoUri, corsOrigins, superAdminSignupPin, jwtSecret }